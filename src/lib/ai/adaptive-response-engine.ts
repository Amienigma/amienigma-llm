/**
 * AdaptiveResponseEngine
 * Dynamically adjusts AI responses based on user interaction patterns,
 * feedback signals, context length, and quality metrics.
 * Integrates with existing engines like ResponseQualityEngine and PersonalizationEngine.
 */

export interface AdaptationSignal {
  type: 'positive' | 'negative' | 'neutral' | 'regenerate' | 'clarify';
  strength: number; // 0-1
  timestamp: number;
  contextSnippet?: string;
}

export interface AdaptationState {
  verbosity: number; // 0.5 - 2.0 multiplier
  formality: number; // 0-1
  creativity: number; // 0-1
  detailLevel: number; // 0-1
  safetyBias: number; // 0-1
  lastUpdated: number;
}

export class AdaptiveResponseEngine {
  private state: AdaptationState;
  private signals: AdaptationSignal[] = [];
  private maxSignals = 50;
  private decayRate = 0.95; // per hour

  constructor(initialState?: Partial<AdaptationState>) {
    this.state = {
      verbosity: 1.0,
      formality: 0.5,
      creativity: 0.6,
      detailLevel: 0.7,
      safetyBias: 0.8,
      lastUpdated: Date.now(),
      ...initialState
    };
  }

  addSignal(signal: AdaptationSignal) {
    this.signals.push({ ...signal, timestamp: Date.now() });
    if (this.signals.length > this.maxSignals) {
      this.signals.shift();
    }
    this._adapt();
  }

  private _adapt() {
    const now = Date.now();
    const recent = this.signals.filter(s => now - s.timestamp < 3600000); // last hour

    let positive = 0, negative = 0;
    recent.forEach(s => {
      const weight = Math.pow(this.decayRate, (now - s.timestamp) / 3600000);
      if (s.type === 'positive') positive += s.strength * weight;
      else if (s.type === 'negative') negative += s.strength * weight;
    });

    const net = positive - negative;
    if (Math.abs(net) > 0.1) {
      this.state.verbosity = Math.max(0.5, Math.min(2.0, this.state.verbosity + net * 0.05));
      this.state.detailLevel = Math.max(0.3, Math.min(1.0, this.state.detailLevel + net * 0.03));
      this.state.creativity = Math.max(0.2, Math.min(0.9, this.state.creativity + net * 0.02));
    }

    // Safety increases on negative feedback about content
    const safetySignals = recent.filter(s => s.type === 'negative' && s.contextSnippet?.toLowerCase().includes('unsafe'));
    if (safetySignals.length > 0) {
      this.state.safetyBias = Math.min(1.0, this.state.safetyBias + 0.05);
    }

    this.state.lastUpdated = now;
  }

  getAdaptedPromptModifiers(): string {
    const mods: string[] = [];
    if (this.state.verbosity > 1.2) mods.push('Be more detailed and expansive in your response.');
    else if (this.state.verbosity < 0.8) mods.push('Be concise and to the point.');

    if (this.state.formality > 0.7) mods.push('Use formal language.');
    else if (this.state.formality < 0.3) mods.push('Use casual, conversational tone.');

    if (this.state.creativity > 0.7) mods.push('Incorporate creative analogies or examples.');
    if (this.state.detailLevel > 0.8) mods.push('Include step-by-step breakdowns where appropriate.');
    if (this.state.safetyBias > 0.85) mods.push('Prioritize safe and helpful content; avoid edge cases.');

    return mods.join(' ');
  }

  adjustForContextLength(tokenCount: number, maxTokens: number) {
    const ratio = tokenCount / maxTokens;
    if (ratio > 0.8) {
      this.state.verbosity = Math.max(0.5, this.state.verbosity * 0.85);
      this.state.detailLevel = Math.max(0.4, this.state.detailLevel * 0.9);
    }
  }

  getState(): AdaptationState {
    return { ...this.state };
  }

  reset() {
    this.signals = [];
    this.state = {
      verbosity: 1.0,
      formality: 0.5,
      creativity: 0.6,
      detailLevel: 0.7,
      safetyBias: 0.8,
      lastUpdated: Date.now()
    };
  }

  // Serialize for persistence
  serialize(): string {
    return JSON.stringify({ state: this.state, signals: this.signals.slice(-20) });
  }

  static deserialize(data: string): AdaptiveResponseEngine {
    const parsed = JSON.parse(data);
    const engine = new AdaptiveResponseEngine(parsed.state);
    engine.signals = parsed.signals || [];
    return engine;
  }
}

export default AdaptiveResponseEngine;
