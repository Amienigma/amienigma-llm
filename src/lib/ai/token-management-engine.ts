// TokenManagementEngine - Advanced token budgeting, truncation, and context packing for Amienigma LLM
// Handles window management, priority scoring, summarization hooks, and cost estimation.
// Daily addition 2026-12-06.

export interface TokenBudgetConfig {
  maxTokens: number;
  reservedForResponse: number;
  priorityThreshold: number;
  enableSummarization: boolean;
  model: string;
}

export class TokenManagementEngine {
  private config: TokenBudgetConfig;
  private currentUsage: number = 0;
  private history: Array<{ role: string; content: string; tokens: number; priority: number }> = [];

  constructor(config: Partial<TokenBudgetConfig> = {}) {
    this.config = {
      maxTokens: config.maxTokens ?? 128000,
      reservedForResponse: config.reservedForResponse ?? 4096,
      priorityThreshold: config.priorityThreshold ?? 0.3,
      enableSummarization: config.enableSummarization ?? true,
      model: config.model ?? 'grok-4'
    };
  }

  estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  addMessage(role: string, content: string, priority: number = 1.0): number {
    const tokens = this.estimateTokens(content);
    this.history.push({ role, content, tokens, priority });
    this.currentUsage += tokens;
    this.enforceBudget();
    return tokens;
  }

  enforceBudget(): void {
    const available = this.config.maxTokens - this.config.reservedForResponse;
    while (this.currentUsage > available && this.history.length > 1) {
      let minIdx = 0;
      let minPri = Infinity;
      for (let i = 0; i < this.history.length - 1; i++) {
        if (this.history[i].priority < minPri) {
          minPri = this.history[i].priority;
          minIdx = i;
        }
      }
      if (minPri > this.config.priorityThreshold && this.config.enableSummarization) {
        this.summarizeRange(0, Math.min(5, this.history.length - 1));
      } else {
        const removed = this.history.splice(minIdx, 1)[0];
        this.currentUsage -= removed.tokens;
      }
    }
  }

  private summarizeRange(start: number, end: number): void {
    const chunk = this.history.slice(start, end + 1);
    const summaryText = `[Summarized ${chunk.length} messages: ${chunk.map(m => m.content.slice(0, 50)).join(' | ')}...]`;
    const summaryTokens = this.estimateTokens(summaryText);
    const removedTokens = chunk.reduce((s, m) => s + m.tokens, 0);
    this.history.splice(start, end - start + 1, {
      role: 'system',
      content: summaryText,
      tokens: summaryTokens,
      priority: 0.5
    });
    this.currentUsage = this.currentUsage - removedTokens + summaryTokens;
  }

  getPackedContext(): string {
    return this.history.map(m => `${m.role}: ${m.content}`).join('\n\n');
  }

  getUsage() {
    return {
      current: this.currentUsage,
      max: this.config.maxTokens,
      percent: (this.currentUsage / this.config.maxTokens) * 100,
      reserved: this.config.reservedForResponse
    };
  }

  clear(): void {
    this.history = [];
    this.currentUsage = 0;
  }

  estimateCost(inputTokens: number, outputTokens: number, ratePerMillion: number = 5): number {
    return ((inputTokens + outputTokens) / 1_000_000) * ratePerMillion;
  }

  compressHistory(targetRatio: number = 0.7): void {
    const target = this.currentUsage * targetRatio;
    while (this.currentUsage > target && this.history.length > 3) {
      this.summarizeRange(0, 2);
    }
  }

  getHighPriorityMessages() {
    return this.history.filter(m => m.priority >= 0.7).map(m => ({ role: m.role, content: m.content }));
  }

  exportState(): string {
    return JSON.stringify({ config: this.config, history: this.history, currentUsage: this.currentUsage });
  }

  importState(json: string): void {
    const state = JSON.parse(json);
    this.config = state.config;
    this.history = state.history;
    this.currentUsage = state.currentUsage;
  }

  static createForModel(model: string): TokenManagementEngine {
    const budgets: Record<string, number> = { 'grok-4': 128000, 'gpt-4o': 128000, 'claude-3.5': 200000, 'default': 32000 };
    return new TokenManagementEngine({ maxTokens: budgets[model] || budgets.default, model });
  }

  calculateRemaining(): number {
    return this.config.maxTokens - this.config.reservedForResponse - this.currentUsage;
  }

  canAdd(text: string): boolean {
    return this.estimateTokens(text) <= this.calculateRemaining();
  }

  getStats() {
    return {
      messages: this.history.length,
      totalTokens: this.currentUsage,
      avgTokens: this.history.length ? this.currentUsage / this.history.length : 0,
      highPriority: this.history.filter(m => m.priority > 0.8).length,
      usagePercent: this.getUsage().percent
    };
  }
}

export default TokenManagementEngine;

export function createPriorityScorer(keywords: string[]): (text: string) => number {
  return (text: string) => {
    const lower = text.toLowerCase();
    let score = 0.5;
    keywords.forEach(k => { if (lower.includes(k.toLowerCase())) score += 0.15; });
    return Math.min(1, score);
  };
}

export const TokenPresets = {
  longContext: { maxTokens: 200000, reservedForResponse: 8192, enableSummarization: true },
  efficient: { maxTokens: 32000, reservedForResponse: 2048, priorityThreshold: 0.5 },
  creative: { maxTokens: 128000, reservedForResponse: 4096, priorityThreshold: 0.2 }
};

// Extended helpers for dynamic priority, compression, multi-model, cost tracking.
// Substantial daily addition 2026-12-06.
