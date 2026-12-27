/**
 * AdaptiveMemoryEngine
 * Dynamic memory management for Amienigma LLM conversations.
 * Supports hierarchical memory, relevance scoring, compression, and retrieval.
 * Integrates with conversation history and knowledge graph.
 * 
 * @module AdaptiveMemoryEngine
 * @version 2026-12-26
 */

import { EventEmitter } from 'events';

export interface MemoryNode {
  id: string;
  content: string;
  embedding?: number[];
  timestamp: number;
  relevance: number;
  accessCount: number;
  tags: string[];
  parentId?: string;
  children: string[];
}

export class AdaptiveMemoryEngine extends EventEmitter {
  private memories: Map<string, MemoryNode> = new Map();
  private maxCapacity: number = 10000;
  private compressionThreshold: number = 0.7;
  private relevanceDecay: number = 0.95;
  private currentContext: string[] = [];

  constructor(options: {
    maxCapacity?: number;
    compressionThreshold?: number;
    relevanceDecay?: number;
  } = {}) {
    super();
    this.maxCapacity = options.maxCapacity || 10000;
    this.compressionThreshold = options.compressionThreshold || 0.7;
    this.relevanceDecay = options.relevanceDecay || 0.95;
  }

  async addMemory(content: string, tags: string[] = [], parentId?: string): Promise<string> {
    const id = this._generateId();
    const node: MemoryNode = {
      id,
      content,
      timestamp: Date.now(),
      relevance: 1.0,
      accessCount: 0,
      tags,
      parentId,
      children: []
    };

    if (parentId && this.memories.has(parentId)) {
      this.memories.get(parentId)!.children.push(id);
    }

    this.memories.set(id, node);
    this.emit('memoryAdded', node);

    if (this.memories.size > this.maxCapacity) {
      await this._pruneLowRelevance();
    }

    return id;
  }

  async retrieveRelevant(query: string, limit: number = 5): Promise<MemoryNode[]> {
    // Simple keyword + tag matching; real impl would use embeddings
    const scored = Array.from(this.memories.values()).map(node => {
      let score = node.relevance;
      const lower = query.toLowerCase();
      if (node.content.toLowerCase().includes(lower)) score += 0.5;
      node.tags.forEach(tag => {
        if (lower.includes(tag.toLowerCase())) score += 0.3;
      });
      return { node, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const results = scored.slice(0, limit).map(s => {
      s.node.accessCount++;
      s.node.relevance = Math.min(1.0, s.node.relevance + 0.05);
      return s.node;
    });

    this.emit('retrieved', results);
    return results;
  }

  async compressMemories(threshold: number = this.compressionThreshold): Promise<number> {
    let compressed = 0;
    const toCompress: MemoryNode[] = [];

    this.memories.forEach(node => {
      if (node.relevance < threshold && node.accessCount < 2) {
        toCompress.push(node);
      }
    });

    // Group by tags or parent for summarization
    for (const node of toCompress) {
      if (node.children.length === 0) {
        // Simple truncation compression
        node.content = node.content.slice(0, 100) + '... [compressed]';
        node.relevance *= 0.5;
        compressed++;
      }
    }

    this.emit('compressed', compressed);
    return compressed;
  }

  decayRelevance(): void {
    this.memories.forEach(node => {
      node.relevance *= this.relevanceDecay;
    });
  }

  private async _pruneLowRelevance(): Promise<void> {
    const sorted = Array.from(this.memories.values())
      .sort((a, b) => a.relevance - b.relevance);
    
    const toRemove = sorted.slice(0, Math.floor(this.maxCapacity * 0.1));
    toRemove.forEach(node => {
      this.memories.delete(node.id);
      this.emit('pruned', node.id);
    });
  }

  private _generateId(): string {
    return `mem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  getStats() {
    return {
      total: this.memories.size,
      averageRelevance: Array.from(this.memories.values())
        .reduce((sum, n) => sum + n.relevance, 0) / Math.max(1, this.memories.size),
      mostAccessed: Array.from(this.memories.values())
        .sort((a, b) => b.accessCount - a.accessCount)[0]?.id
    };
  }

  exportMemories(): MemoryNode[] {
    return Array.from(this.memories.values());
  }

  importMemories(nodes: MemoryNode[]): void {
    nodes.forEach(node => this.memories.set(node.id, node));
  }

  // Hierarchical traversal
  getSubtree(rootId: string, depth: number = 3): MemoryNode[] {
    const result: MemoryNode[] = [];
    const queue: { id: string; d: number }[] = [{ id: rootId, d: 0 }];
    const visited = new Set<string>();

    while (queue.length) {
      const { id, d } = queue.shift()!;
      if (visited.has(id) || d > depth) continue;
      visited.add(id);
      const node = this.memories.get(id);
      if (node) {
        result.push(node);
        node.children.forEach(child => queue.push({ id: child, d: d + 1 }));
      }
    }
    return result;
  }

  // Context window management
  updateContext(newContext: string[]): void {
    this.currentContext = newContext.slice(-20); // keep last 20
    // Boost relevance of related memories
    this.currentContext.forEach(item => {
      this.memories.forEach(node => {
        if (node.content.includes(item)) {
          node.relevance = Math.min(1.0, node.relevance + 0.1);
        }
      });
    });
  }

  clear(): void {
    this.memories.clear();
    this.emit('cleared');
  }
}

export default AdaptiveMemoryEngine;
