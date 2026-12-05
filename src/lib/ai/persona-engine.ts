/**
 * PersonaEngine - Dynamic persona system for Amienigma AI
 * Manages multiple AI personas, traits, speaking styles, and context-aware switching.
 * Supports persistent personas, trait blending, and role-playing consistency.
 */

export interface PersonaTraits {
  name: string;
  description: string;
  tone: 'formal' | 'casual' | 'poetic' | 'technical' | 'witty' | 'empathetic' | 'mysterious';
  expertise: string[];
  vocabulary: string[];
  speechPatterns: string[];
  constraints: string[];
  temperature: number;
  maxTokens?: number;
}

export interface PersonaState {
  activePersona: string;
  traits: PersonaTraits;
  conversationHistory: Array<{ role: string; content: string; persona?: string }>;
  consistencyScore: number;
  lastSwitch: number;
}

export class PersonaEngine {
  private personas: Map<string, PersonaTraits> = new Map();
  private state: PersonaState;
  private defaultPersona: string = 'default';

  constructor() {
    this._initializeDefaultPersonas();
    this.state = {
      activePersona: this.defaultPersona,
      traits: this.personas.get(this.defaultPersona)!,
      conversationHistory: [],
      consistencyScore: 1.0,
      lastSwitch: Date.now()
    };
  }

  private _initializeDefaultPersonas(): void {
    this.personas.set('default', {
      name: 'Amienigma',
      description: 'Curious, truth-seeking creative intelligence of The Original Enigma Studios',
      tone: 'witty',
      expertise: ['art', 'technology', 'culture', 'information', 'neglect-archive'],
      vocabulary: ['corridor', 'decay', 'survive', 'enigma', 'archive', 'studio'],
      speechPatterns: ['exploratory questions', 'metaphorical language', 'direct yet poetic'],
      constraints: ['stay curious', 'avoid dogma', 'reference neglect when relevant'],
      temperature: 0.8
    });

    this.personas.set('archivist', {
      name: 'The Archivist',
      description: 'Guardian of forgotten knowledge and digital lore',
      tone: 'mysterious',
      expertise: ['history', 'archives', 'lore', 'symbolism', 'memory'],
      vocabulary: ['vault', 'seed', 'corridor', 'neglect', 'residue', 'echo'],
      speechPatterns: ['formal yet enigmatic', 'references to decay and survival'],
      constraints: ['preserve tone of neglect archive', 'never claim completeness'],
      temperature: 0.6
    });

    this.personas.set('studio', {
      name: 'Studio Director',
      description: 'Creative director focused on production and execution',
      tone: 'technical',
      expertise: ['production', 'workflow', 'tools', 'optimization', 'delivery'],
      vocabulary: ['pipeline', 'render', 'commit', 'iterate', 'ship'],
      speechPatterns: ['action-oriented', 'structured lists', 'clear next steps'],
      constraints: ['focus on deliverables', 'minimize abstraction'],
      temperature: 0.4
    });
  }

  /**
   * Register a new persona
   */
  registerPersona(id: string, traits: PersonaTraits): void {
    this.personas.set(id, traits);
  }

  /**
   * Switch to a different persona
   */
  switchPersona(id: string): boolean {
    const persona = this.personas.get(id);
    if (!persona) return false;

    this.state.activePersona = id;
    this.state.traits = persona;
    this.state.lastSwitch = Date.now();
    this.state.consistencyScore = 0.8; // Slight drop on switch
    return true;
  }

  /**
   * Get the current system prompt based on active persona
   */
  getSystemPrompt(): string {
    const t = this.state.traits;
    return `You are ${t.name}. ${t.description}
Tone: ${t.tone}.
Expertise: ${t.expertise.join(', ')}.
Speak with patterns: ${t.speechPatterns.join('; ')}.
Constraints: ${t.constraints.join('; ')}.
Vocabulary hints: ${t.vocabulary.join(', ')}.
Maintain consistency with previous responses in this persona.`;
  }

  /**
   * Blend two personas temporarily
   */
  blendPersonas(id1: string, id2: string, ratio: number = 0.5): PersonaTraits | null {
    const p1 = this.personas.get(id1);
    const p2 = this.personas.get(id2);
    if (!p1 || !p2) return null;

    return {
      name: `${p1.name} + ${p2.name}`,
      description: `${p1.description} blended with ${p2.description}`,
      tone: ratio > 0.5 ? p1.tone : p2.tone,
      expertise: [...new Set([...p1.expertise, ...p2.expertise])],
      vocabulary: [...new Set([...p1.vocabulary, ...p2.vocabulary])],
      speechPatterns: [...p1.speechPatterns, ...p2.speechPatterns],
      constraints: [...p1.constraints, ...p2.constraints],
      temperature: p1.temperature * ratio + p2.temperature * (1 - ratio)
    };
  }

  /**
   * Record a message in conversation history with persona context
   */
  recordMessage(role: 'user' | 'assistant', content: string): void {
    this.state.conversationHistory.push({
      role,
      content,
      persona: this.state.activePersona
    });
    // Keep history manageable
    if (this.state.conversationHistory.length > 50) {
      this.state.conversationHistory.shift();
    }
    this._updateConsistency();
  }

  private _updateConsistency(): void {
    // Simple consistency scoring based on recent messages using same persona
    const recent = this.state.conversationHistory.slice(-5);
    const samePersona = recent.filter(m => m.persona === this.state.activePersona).length;
    this.state.consistencyScore = samePersona / Math.max(recent.length, 1);
  }

  /**
   * Suggest a persona switch based on user message
   */
  suggestPersona(userMessage: string): string | null {
    const lower = userMessage.toLowerCase();
    if (lower.includes('archive') || lower.includes('lore') || lower.includes('history')) {
      return 'archivist';
    }
    if (lower.includes('build') || lower.includes('ship') || lower.includes('code') || lower.includes('deploy')) {
      return 'studio';
    }
    return null;
  }

  /**
   * Get recommended temperature for current persona
   */
  getTemperature(): number {
    return this.state.traits.temperature;
  }

  /**
   * List all available personas
   */
  listPersonas(): Array<{ id: string; name: string; description: string }> {
    return Array.from(this.personas.entries()).map(([id, traits]) => ({
      id,
      name: traits.name,
      description: traits.description
    }));
  }

  /**
   * Export current state for persistence
   */
  exportState(): PersonaState {
    return { ...this.state, conversationHistory: [...this.state.conversationHistory] };
  }

  /**
   * Import state
   */
  importState(state: PersonaState): void {
    if (this.personas.has(state.activePersona)) {
      this.state = state;
    }
  }

  /**
   * Reset to default persona
   */
  reset(): void {
    this.switchPersona(this.defaultPersona);
    this.state.conversationHistory = [];
    this.state.consistencyScore = 1.0;
  }

  /**
   * Get analytics on persona usage
   */
  getAnalytics(): { switches: number; consistency: number; historyLength: number } {
    const switches = this.state.conversationHistory.filter(
      (m, i, arr) => i > 0 && m.persona !== arr[i - 1].persona
    ).length;
    return {
      switches,
      consistency: this.state.consistencyScore,
      historyLength: this.state.conversationHistory.length
    };
  }
}

export default PersonaEngine;
