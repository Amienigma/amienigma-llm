/**
 * SemanticCacheEngine - Intelligent semantic caching for Amienigma LLM responses
 * Uses embedding similarity to cache and retrieve semantically equivalent responses,
 * reducing latency and token costs while maintaining quality.
 * 
 * @module SemanticCacheEngine
 * @version 1.0.0
 * @date 2026-12-21
 */

export interface CacheEntry {
  id: string;
  prompt: string;
  embedding: number[];
  response: string;
  timestamp: number;
  hits: number;
  tokens: number;
  metadata?: Record<string, any>;
}

export class SemanticCacheEngine {
  private cache: Map<string, CacheEntry> = new Map();
  private embeddingDim = 384;
  private similarityThreshold = 0.85;
  private maxEntries = 1000;
  private ttlMs = 24 * 60 * 60 * 1000; // 24h

  constructor(options: {
    threshold?: number;
    maxEntries?: number;
    ttlMs?: number;
  } = {}) {
    this.similarityThreshold = options.threshold ?? 0.85;
    this.maxEntries = options.maxEntries ?? 1000;
    this.ttlMs = options.ttlMs ?? this.ttlMs;
  }

  async get(prompt: string, embedFn: (text: string) => Promise<number[]>): Promise<CacheEntry | null> {
    const embedding = await embedFn(prompt);
    let best: { entry: CacheEntry; score: number } | null = null;

    for (const entry of this.cache.values()) {
      if (Date.now() - entry.timestamp > this.ttlMs) continue;
      const score = this.cosineSimilarity(embedding, entry.embedding);
      if (score >= this.similarityThreshold && (!best || score > best.score)) {
        best = { entry, score };
      }
    }

    if (best) {
      best.entry.hits++;
      return best.entry;
    }
    return null;
  }

  async set(prompt: string, response: string, embedFn: (text: string) => Promise<number[]>, metadata?: Record<string, any>) {
    if (this.cache.size >= this.maxEntries) {
      this.evictLRU();
    }
    const embedding = await embedFn(prompt);
    const id = this.generateId();
    const entry: CacheEntry = {
      id,
      prompt,
      embedding,
      response,
      timestamp: Date.now(),
      hits: 0,
      tokens: this.estimateTokens(response),
      metadata
    };
    this.cache.set(id, entry);
    return entry;
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB) + 1e-8);
  }

  private evictLRU() {
    let oldest: CacheEntry | null = null;
    for (const entry of this.cache.values()) {
      if (!oldest || entry.timestamp < oldest.timestamp) oldest = entry;
    }
    if (oldest) this.cache.delete(oldest.id);
  }

  private generateId(): string {
    return `cache_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  clear() {
    this.cache.clear();
  }

  stats() {
    const entries = Array.from(this.cache.values());
    return {
      size: entries.length,
      totalHits: entries.reduce((s, e) => s + e.hits, 0),
      avgAgeMs: entries.length ? entries.reduce((s, e) => s + (Date.now() - e.timestamp), 0) / entries.length : 0,
      totalTokensSaved: entries.reduce((s, e) => s + e.tokens * e.hits, 0)
    };
  }

  // Advanced: cluster similar entries
  cluster(threshold = 0.9): Map<string, CacheEntry[]> {
    const clusters = new Map<string, CacheEntry[]>();
    const used = new Set<string>();
    for (const entry of this.cache.values()) {
      if (used.has(entry.id)) continue;
      const cluster: CacheEntry[] = [entry];
      used.add(entry.id);
      for (const other of this.cache.values()) {
        if (used.has(other.id)) continue;
        if (this.cosineSimilarity(entry.embedding, other.embedding) >= threshold) {
          cluster.push(other);
          used.add(other.id);
        }
      }
      clusters.set(entry.id, cluster);
    }
    return clusters;
  }

  // Prefetch related
  async prefetchRelated(prompt: string, embedFn: (t: string) => Promise<number[]>, count = 3) {
    const emb = await embedFn(prompt);
    const scored = Array.from(this.cache.values())
      .map(e => ({ e, score: this.cosineSimilarity(emb, e.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, count);
    return scored.map(s => s.e);
  }

  // Export/import for persistence
  export(): string {
    return JSON.stringify(Array.from(this.cache.values()));
  }

  import(data: string) {
    const entries: CacheEntry[] = JSON.parse(data);
    entries.forEach(e => this.cache.set(e.id, e));
  }
}

export class HybridCacheEngine extends SemanticCacheEngine {
  private exactCache = new Map<string, string>();

  async get(prompt: string, embedFn: (text: string) => Promise<number[]>): Promise<CacheEntry | null> {
    const exact = this.exactCache.get(prompt);
    if (exact) {
      return {
        id: 'exact',
        prompt,
        embedding: [],
        response: exact,
        timestamp: Date.now(),
        hits: 1,
        tokens: this.estimateTokens(exact)
      };
    }
    return super.get(prompt, embedFn);
  }

  async set(prompt: string, response: string, embedFn: (text: string) => Promise<number[]>, metadata?: Record<string, any>) {
    this.exactCache.set(prompt, response);
    return super.set(prompt, response, embedFn, metadata);
  }
}

export const CachePresets = {
  aggressive: { threshold: 0.75, maxEntries: 5000, ttlMs: 7 * 24 * 60 * 60 * 1000 },
  balanced: { threshold: 0.85, maxEntries: 1000, ttlMs: 24 * 60 * 60 * 1000 },
  strict: { threshold: 0.95, maxEntries: 200, ttlMs: 60 * 60 * 1000 }
};

export function createEmbeddingStub(dim = 384) {
  return async (text: string) => {
    const emb = new Array(dim).fill(0);
    for (let i = 0; i < text.length; i++) {
      emb[i % dim] += text.charCodeAt(i) / 255;
    }
    const norm = Math.sqrt(emb.reduce((s, v) => s + v * v, 0));
    return emb.map(v => v / (norm || 1));
  };
}

export async function benchmarkCache(engine: SemanticCacheEngine, prompts: string[]) {
  const embed = createEmbeddingStub();
  const start = performance.now();
  let hits = 0;
  for (const p of prompts) {
    const hit = await engine.get(p, embed);
    if (hit) hits++;
    else await engine.set(p, `Response to: ${p}`, embed);
  }
  return { durationMs: performance.now() - start, hitRate: hits / prompts.length };
}

console.log('SemanticCacheEngine loaded - amienigma-llm daily addition 2026-12-21');
