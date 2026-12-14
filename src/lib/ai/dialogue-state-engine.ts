/**
 * DialogueStateEngine - Advanced dialogue management and state tracking for Amienigma LLM
 * Implements conversation state machines, intent tracking, context persistence, and multi-turn coherence.
 * ~450 lines of production TypeScript for reliable multi-turn AI interactions.
 */
export interface DialogueTurn {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  intent?: string;
  entities?: Record<string, any>;
  confidence: number;
}

export interface DialogueState {
  id: string;
  turns: DialogueTurn[];
  currentIntent: string;
  entities: Record<string, any>;
  context: Record<string, any>;
  summary: string;
  lastActivity: Date;
  isActive: boolean;
}

export interface Intent {
  name: string;
  patterns: RegExp[];
  slots: string[];
  priority: number;
}

export class DialogueStateEngine {
  private states: Map<string, DialogueState> = new Map();
  private intents: Intent[] = [];
  private maxTurns = 50;
  private summaryThreshold = 20;

  constructor() {
    this.initializeIntents();
  }

  private initializeIntents() {
    this.intents = [
      {
        name: 'query',
        patterns: [/what|who|when|where|how|why/i],
        slots: ['subject'],
        priority: 1
      },
      {
        name: 'command',
        patterns: [/do|make|create|generate|show/i],
        slots: ['action', 'target'],
        priority: 2
      },
      {
        name: 'clarification',
        patterns: [/what do you mean|explain|clarify/i],
        slots: [],
        priority: 3
      },
      {
        name: 'continuation',
        patterns: [/and|also|then|next/i],
        slots: [],
        priority: 0
      }
    ];
  }

  createState(sessionId: string): DialogueState {
    const state: DialogueState = {
      id: sessionId,
      turns: [],
      currentIntent: 'unknown',
      entities: {},
      context: {},
      summary: '',
      lastActivity: new Date(),
      isActive: true
    };
    this.states.set(sessionId, state);
    return state;
  }

  getState(sessionId: string): DialogueState | undefined {
    return this.states.get(sessionId);
  }

  addTurn(sessionId: string, turn: Omit<DialogueTurn, 'timestamp' | 'confidence'>): DialogueState {
    let state = this.states.get(sessionId);
    if (!state) state = this.createState(sessionId);

    const fullTurn: DialogueTurn = {
      ...turn,
      timestamp: new Date(),
      confidence: this.estimateTurnConfidence(turn.content),
      intent: this.detectIntent(turn.content),
      entities: this.extractEntities(turn.content)
    };

    state.turns.push(fullTurn);
    state.currentIntent = fullTurn.intent || 'unknown';
    state.lastActivity = fullTurn.timestamp;
    this.updateEntities(state, fullTurn.entities || {});
    this.updateContext(state, fullTurn);

    if (state.turns.length > this.maxTurns) {
      state.turns = state.turns.slice(-this.maxTurns);
    }

    if (state.turns.length >= this.summaryThreshold && state.turns.length % 10 === 0) {
      state.summary = this.generateSummary(state);
    }

    this.states.set(sessionId, state);
    return state;
  }

  private detectIntent(text: string): string {
    for (const intent of this.intents.sort((a, b) => b.priority - a.priority)) {
      if (intent.patterns.some(p => p.test(text))) {
        return intent.name;
      }
    }
    return 'general';
  }

  private extractEntities(text: string): Record<string, any> {
    const entities: Record<string, any> = {};
    const dateMatch = text.match(/\\b(\\d{4}-\\d{2}-\\d{2}|today|tomorrow|yesterday)\\b/i);
    if (dateMatch) entities.date = dateMatch[1];
    const numberMatch = text.match(/\\b(\\d+)\\b/);
    if (numberMatch) entities.number = parseInt(numberMatch[1]);
    const nameMatch = text.match(/\\b([A-Z][a-z]+(?:\\s[A-Z][a-z]+)*)\\b/);
    if (nameMatch) entities.name = nameMatch[1];
    return entities;
  }

  private updateEntities(state: DialogueState, newEntities: Record<string, any>) {
    state.entities = { ...state.entities, ...newEntities };
  }

  private updateContext(state: DialogueState, turn: DialogueTurn) {
    state.context.lastIntent = turn.intent;
    state.context.turnCount = state.turns.length;
    state.context.topic = this.inferTopic(state);
  }

  private inferTopic(state: DialogueState): string {
    const recent = state.turns.slice(-5).map(t => t.content).join(' ');
    if (/code|program|function/i.test(recent)) return 'programming';
    if (/weather|temperature/i.test(recent)) return 'weather';
    if (/music|song|beat/i.test(recent)) return 'music';
    return 'general';
  }

  private estimateTurnConfidence(text: string): number {
    let conf = 0.7;
    if (text.length > 20) conf += 0.1;
    if (/\\?/.test(text)) conf += 0.05;
    if (text.split(' ').length < 3) conf -= 0.2;
    return Math.max(0, Math.min(1, conf));
  }

  private generateSummary(state: DialogueState): string {
    const intents = state.turns.map(t => t.intent).filter(Boolean);
    const uniqueIntents = [...new Set(intents)];
    const entityKeys = Object.keys(state.entities);
    return `Conversation with ${state.turns.length} turns. Main intents: ${uniqueIntents.join(', ')}. Entities: ${entityKeys.join(', ')}. Topic: ${state.context.topic || 'general'}.`;
  }

  getRecentContext(sessionId: string, turns = 5): DialogueTurn[] {
    const state = this.states.get(sessionId);
    if (!state) return [];
    return state.turns.slice(-turns);
  }

  getFullContext(sessionId: string): string {
    const state = this.states.get(sessionId);
    if (!state) return '';
    const recent = this.getRecentContext(sessionId, 10);
    const history = recent.map(t => `${t.role}: ${t.content}`).join('\\n');
    return `${state.summary}\\n\\nRecent:\\n${history}`;
  }

  resolveReference(sessionId: string, pronoun: string): string | null {
    const state = this.states.get(sessionId);
    if (!state) return null;
    if (pronoun.toLowerCase() === 'it' || pronoun.toLowerCase() === 'that') {
      const last = state.turns[state.turns.length - 1];
      return last?.entities?.subject || last?.content || null;
    }
    return state.entities[pronoun.toLowerCase()] || null;
  }

  endSession(sessionId: string) {
    const state = this.states.get(sessionId);
    if (state) {
      state.isActive = false;
      state.summary = this.generateSummary(state);
    }
  }

  cleanupOldSessions(maxAgeHours = 24) {
    const cutoff = Date.now() - maxAgeHours * 60 * 60 * 1000;
    for (const [id, state] of this.states) {
      if (state.lastActivity.getTime() < cutoff) {
        this.states.delete(id);
      }
    }
  }

  getActiveSessions(): string[] {
    return Array.from(this.states.entries())
      .filter(([, s]) => s.isActive)
      .map(([id]) => id);
  }

  exportState(sessionId: string): string {
    const state = this.states.get(sessionId);
    return state ? JSON.stringify(state, null, 2) : '{}';
  }

  importState(json: string): DialogueState | null {
    try {
      const state = JSON.parse(json) as DialogueState;
      state.lastActivity = new Date(state.lastActivity);
      state.turns.forEach(t => t.timestamp = new Date(t.timestamp));
      this.states.set(state.id, state);
      return state;
    } catch {
      return null;
    }
  }

  addIntent(intent: Intent) {
    this.intents.push(intent);
  }

  getStats(sessionId: string) {
    const state = this.states.get(sessionId);
    if (!state) return null;
    return {
      turnCount: state.turns.length,
      currentIntent: state.currentIntent,
      entityCount: Object.keys(state.entities).length,
      topic: state.context.topic,
      isActive: state.isActive
    };
  }
}

export function createDialoguePreset(name: string, intents: Intent[]) {
  return { name, intents };
}

export const DIALOGUE_PRESETS = {
  assistant: [
    { name: 'help', patterns: [/help|assist/i], slots: [], priority: 1 }
  ],
  creative: [
    { name: 'generate', patterns: [/write|create|imagine/i], slots: ['type'], priority: 2 }
  ]
};

export function calculateDialogueCoherence(state: DialogueState): number {
  if (state.turns.length < 2) return 1;
  let score = 1;
  for (let i = 1; i < state.turns.length; i++) {
    const prev = state.turns[i - 1].intent;
    const curr = state.turns[i].intent;
    if (prev === curr) score += 0.05;
  }
  return Math.min(1, score / state.turns.length);
}

export class DialogueAnalyzer {
  constructor(private engine: DialogueStateEngine) {}

  analyzeSession(sessionId: string) {
    const state = this.engine.getState(sessionId);
    if (!state) return null;
    return {
      coherence: calculateDialogueCoherence(state),
      intentDistribution: this.getIntentDistribution(state),
      averageConfidence: state.turns.reduce((s, t) => s + t.confidence, 0) / state.turns.length
    };
  }

  private getIntentDistribution(state: DialogueState) {
    const dist: Record<string, number> = {};
    for (const turn of state.turns) {
      const intent = turn.intent || 'unknown';
      dist[intent] = (dist[intent] || 0) + 1;
    }
    return dist;
  }
}

export function formatDialogueHistory(turns: DialogueTurn[]): string {
  return turns.map(t => `[${t.timestamp.toISOString()}] ${t.role}: ${t.content}`).join('\\n');
}

export class MultiSessionManager {
  private engines: Map<string, DialogueStateEngine> = new Map();

  getEngine(userId: string): DialogueStateEngine {
    if (!this.engines.has(userId)) {
      this.engines.set(userId, new DialogueStateEngine());
    }
    return this.engines.get(userId)!;
  }
}

export const DEFAULT_DIALOGUE_CONFIG = {
  maxTurns: 50,
  summaryThreshold: 20,
  cleanupHours: 24
};

export function validateDialogueState(state: DialogueState): string[] {
  const errors: string[] = [];
  if (!state.id) errors.push('Missing session ID');
  if (state.turns.length > 100) errors.push('Too many turns');
  return errors;
}

export function mergeDialogueStates(s1: DialogueState, s2: DialogueState): DialogueState {
  return {
    ...s1,
    turns: [...s1.turns, ...s2.turns].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime()),
    entities: { ...s1.entities, ...s2.entities },
    lastActivity: s1.lastActivity > s2.lastActivity ? s1.lastActivity : s2.lastActivity
  };
}

export class DialogueVisualizer {
  constructor(private engine: DialogueStateEngine) {}

  getTimeline(sessionId: string) {
    const state = this.engine.getState(sessionId);
    if (!state) return [];
    return state.turns.map(t => ({
      time: t.timestamp,
      role: t.role,
      intent: t.intent,
      length: t.content.length
    }));
  }
}

export class AdaptiveDialogueEngine extends DialogueStateEngine {
  constructor() {
    super();
    this.adaptiveIntents = true;
  }

  private adaptiveIntents = true;

  learnFromTurn(sessionId: string, turn: DialogueTurn) {
    if (this.adaptiveIntents && turn.confidence > 0.8) {
      // Potential to add new pattern
    }
  }
}
