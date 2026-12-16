/**
 * ContextCompressionEngine for Amienigma LLM
 * Compresses long conversation contexts while preserving key information,
 * entities, and semantic meaning for efficient token usage in large language models.
 */

export interface CompressionOptions {
  maxTokens?: number;
  preserveEntities?: boolean;
  summaryStyle?: 'extractive' | 'abstractive' | 'hybrid';
  keyPhrases?: string[];
}

export interface CompressedContext {
  originalLength: number;
  compressedLength: number;
  compressionRatio: number;
  summary: string;
  keyEntities: string[];
  importantSnippets: string[];
  timestamp: number;
}

export class ContextCompressionEngine {
  private history: CompressedContext[] = [];
  private entityCache: Map<string, number> = new Map();

  constructor() {
    console.log('ContextCompressionEngine initialized');
  }

  async compress(text: string, options: CompressionOptions = {}): Promise<CompressedContext> {
    const start = performance.now();
    const originalLength = text.length;
    const maxTokens = options.maxTokens || 500;

    // Simple extractive compression: select key sentences
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10);
    const scored = sentences.map(s => ({
      sentence: s.trim(),
      score: this.scoreSentence(s, options.keyPhrases || [])
    }));

    scored.sort((a, b) => b.score - a.score);
    const selected = scored.slice(0, Math.min(5, Math.ceil(sentences.length * 0.3)));
    const summary = selected.map(s => s.sentence).join('. ') + '.';

    const keyEntities = this.extractEntities(text);
    const importantSnippets = selected.slice(0, 3).map(s => s.sentence);

    const compressed: CompressedContext = {
      originalLength,
      compressedLength: summary.length,
      compressionRatio: summary.length / originalLength,
      summary,
      keyEntities,
      importantSnippets,
      timestamp: Date.now()
    };

    this.history.push(compressed);
    if (this.history.length > 50) this.history.shift();

    console.log(`Compressed in ${performance.now() - start}ms, ratio: ${compressed.compressionRatio.toFixed(2)}`);
    return compressed;
  }

  private scoreSentence(sentence: string, keyPhrases: string[]): number {
    let score = sentence.length / 100; // length bias
    const lower = sentence.toLowerCase();
    keyPhrases.forEach(phrase => {
      if (lower.includes(phrase.toLowerCase())) score += 2;
    });
    // Boost for questions, numbers, proper nouns (simple heuristic)
    if (sentence.includes('?')) score += 1;
    if (/\d+/.test(sentence)) score += 0.5;
    return score;
  }

  private extractEntities(text: string): string[] {
    // Simple capitalized word extraction as proxy for entities
    const words = text.match(/\b[A-Z][a-z]+\b/g) || [];
    const unique = [...new Set(words)];
    unique.forEach(e => {
      this.entityCache.set(e, (this.entityCache.get(e) || 0) + 1);
    });
    return unique.slice(0, 10);
  }

  getCompressionHistory(): CompressedContext[] {
    return [...this.history];
  }

  getTopEntities(limit = 10): Array<{entity: string, count: number}> {
    return Array.from(this.entityCache.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([entity, count]) => ({entity, count}));
  }

  clearHistory() {
    this.history = [];
    this.entityCache.clear();
  }

  // Advanced methods
  async compressConversation(messages: Array<{role: string, content: string}>, options: CompressionOptions = {}): Promise<CompressedContext> {
    const fullText = messages.map(m => `${m.role}: ${m.content}`).join('\n');
    return this.compress(fullText, options);
  }

  estimateTokenSavings(original: string, compressed: CompressedContext): number {
    // Rough estimate: 1 token ~ 4 characters
    return Math.floor((original.length - compressed.compressedLength) / 4);
  }
}

// Helper utilities
export function calculateSimilarity(a: string, b: string): number {
  const setA = new Set(a.toLowerCase().split(/\s+/));
  const setB = new Set(b.toLowerCase().split(/\s+/));
  const intersection = new Set([...setA].filter(x => setB.has(x)));
  const union = new Set([...setA, ...setB]);
  return intersection.size / union.size;
}

export class AdaptiveCompressor {
  private engine = new ContextCompressionEngine();
  private targetRatio = 0.3;

  async adaptiveCompress(text: string): Promise<CompressedContext> {
    let result = await this.engine.compress(text, { maxTokens: 400 });
    let attempts = 0;
    while (result.compressionRatio > this.targetRatio && attempts < 3) {
      result = await this.engine.compress(result.summary, { maxTokens: 300 });
      attempts++;
    }
    return result;
  }

  setTargetRatio(ratio: number) {
    this.targetRatio = Math.max(0.1, Math.min(0.8, ratio));
  }
}

export const DEFAULT_COMPRESSION_OPTIONS: CompressionOptions = {
  maxTokens: 500,
  preserveEntities: true,
  summaryStyle: 'hybrid',
  keyPhrases: ['important', 'key', 'critical', 'must', 'required']
};

console.log('ContextCompressionEngine module loaded');
