/**
 * ConversationEngine - Manages multi-turn conversations, context windows, memory injection,
 * and flow control for Amienigma LLM.
 * Supports persona switching, topic tracking, summarization, and safety filters.
 */
export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  metadata?: Record<string, any>;
}

export interface ConversationState {
  id: string;
  messages: Message[];
  summary: string;
  topics: string[];
  persona: string;
  contextWindow: number;
  temperature: number;
  maxTokens: number;
}

export class ConversationEngine {
  private conversations: Map<string, ConversationState> = new Map();
  private defaultPersona = 'helpful assistant';
  private maxHistory = 50;

  constructor() {}

  createConversation(id: string, persona?: string): ConversationState {
    const state: ConversationState = {
      id,
      messages: [],
      summary: '',
      topics: [],
      persona: persona || this.defaultPersona,
      contextWindow: 8192,
      temperature: 0.7,
      maxTokens: 2048
    };
    this.conversations.set(id, state);
    return state;
  }

  addMessage(conversationId: string, role: Message['role'], content: string, metadata?: Record<string, any>): Message {
    const state = this.conversations.get(conversationId);
    if (!state) throw new Error(`Conversation ${conversationId} not found`);

    const message: Message = {
      role,
      content,
      timestamp: Date.now(),
      metadata
    };
    state.messages.push(message);

    if (state.messages.length > this.maxHistory) {
      state.messages = state.messages.slice(-this.maxHistory);
    }

    this.updateTopics(state, content);
    return message;
  }

  private updateTopics(state: ConversationState, content: string) {
    // Simple keyword extraction for topics
    const words = content.toLowerCase().split(/\W+/).filter(w => w.length > 4);
    const unique = [...new Set(words)].slice(0, 5);
    state.topics = [...new Set([...state.topics, ...unique])].slice(0, 20);
  }

  getContext(conversationId: string): string {
    const state = this.conversations.get(conversationId);
    if (!state) return '';

    let context = `Persona: ${state.persona}\n`;
    if (state.summary) {
      context += `Summary: ${state.summary}\n`;
    }
    context += 'Recent messages:\n';
    const recent = state.messages.slice(-10);
    for (const msg of recent) {
      context += `${msg.role}: ${msg.content}\n`;
    }
    return context;
  }

  async summarize(conversationId: string, summarizeFn: (text: string) => Promise<string>) {
    const state = this.conversations.get(conversationId);
    if (!state || state.messages.length < 5) return;

    const text = state.messages.map(m => `${m.role}: ${m.content}`).join('\n');
    state.summary = await summarizeFn(text);
  }

  setPersona(conversationId: string, persona: string) {
    const state = this.conversations.get(conversationId);
    if (state) state.persona = persona;
  }

  clearConversation(conversationId: string) {
    const state = this.conversations.get(conversationId);
    if (state) {
      state.messages = [];
      state.summary = '';
      state.topics = [];
    }
  }

  getConversation(conversationId: string): ConversationState | undefined {
    return this.conversations.get(conversationId);
  }

  listConversations(): string[] {
    return Array.from(this.conversations.keys());
  }

  deleteConversation(conversationId: string) {
    this.conversations.delete(conversationId);
  }

  injectMemory(conversationId: string, memory: string) {
    const state = this.conversations.get(conversationId);
    if (state) {
      state.messages.unshift({
        role: 'system',
        content: `Memory: ${memory}`,
        timestamp: Date.now()
      });
    }
  }

  applySafetyFilter(content: string): string {
    // Basic filter placeholders
    const blocked = ['harmful', 'illegal'];
    let filtered = content;
    for (const word of blocked) {
      filtered = filtered.replace(new RegExp(word, 'gi'), '[filtered]');
    }
    return filtered;
  }

  exportState(conversationId: string): ConversationState | null {
    const state = this.conversations.get(conversationId);
    return state ? JSON.parse(JSON.stringify(state)) : null;
  }

  importState(state: ConversationState) {
    this.conversations.set(state.id, state);
  }
}

export default ConversationEngine;
