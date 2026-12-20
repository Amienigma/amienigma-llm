/**
 * ContextSummarizationEngine - Intelligent context window management for Amienigma LLM
 * Compresses conversation history while preserving key facts and intent.
 * Daily addition 2026-12-19
 */

export class ContextSummarizationEngine {
  private maxTokens: number;
  private summaryCache: Map<string, string>;
  private factExtractor: FactExtractor;
  private history: ConversationTurn[];

  constructor(maxTokens: number = 4096) {
    this.maxTokens = maxTokens;
    this.summaryCache = new Map();
    this.factExtractor = new FactExtractor();
    this.history = [];
  }

  async summarize(history: ConversationTurn[]): Promise<string> {
    this.history = history;
    const key = this._hashHistory(history);
    if (this.summaryCache.has(key)) {
      return this.summaryCache.get(key)!;
    }

    const facts = this.factExtractor.extract(history);
    const recent = history.slice(-5);
    const summary = this._buildSummary(facts, recent);
    this.summaryCache.set(key, summary);
    return summary;
  }

  private _buildSummary(facts: string[], recent: ConversationTurn[]): string {
    let summary = "Conversation Summary:\n";
    summary += "Key Facts:\n";
    facts.forEach((f, i) => {
      summary += `${i + 1}. ${f}\n`;
    });
    summary += "\nRecent Turns:\n";
    recent.forEach(turn => {
      summary += `${turn.role}: ${turn.content.slice(0, 200)}...\n`;
    });
    return summary;
  }

  private _hashHistory(history: ConversationTurn[]): string {
    return history.map(t => t.content.slice(0, 50)).join('|').slice(0, 100);
  }

  getTokenEstimate(text: string): number {
    // Rough estimate: 1 token ≈ 4 characters
    return Math.ceil(text.length / 4);
  }

  shouldSummarize(currentTokens: number): boolean {
    return currentTokens > this.maxTokens * 0.8;
  }

  clearCache() {
    this.summaryCache.clear();
  }

  getStats() {
    return {
      cacheSize: this.summaryCache.size,
      historyLength: this.history.length,
      maxTokens: this.maxTokens
    };
  }
}

class FactExtractor {
  extract(history: ConversationTurn[]): string[] {
    const facts: string[] = [];
    history.forEach(turn => {
      if (turn.content.includes('name is') || turn.content.includes('I am')) {
        facts.push(this._extractIdentity(turn.content));
      }
      if (turn.content.includes('prefer') || turn.content.includes('like')) {
        facts.push(this._extractPreference(turn.content));
      }
    });
    return [...new Set(facts)].slice(0, 10);
  }

  private _extractIdentity(text: string): string {
    const match = text.match(/(?:name is|I am)\s+(\w+)/i);
    return match ? `User name: ${match[1]}` : 'User identity mentioned';
  }

  private _extractPreference(text: string): string {
    return text.slice(0, 80);
  }
}

interface ConversationTurn {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: number;
}

export function createContextSummarizer(maxTokens?: number) {
  return new ContextSummarizationEngine(maxTokens);
}
