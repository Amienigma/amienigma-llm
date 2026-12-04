/**
 * PromptOptimizerEngine - Advanced prompt optimization and refinement system
 * for Amienigma LLM. Handles template expansion, chain-of-thought structuring,
 * few-shot example selection, and iterative refinement.
 */

export interface PromptTemplate {
  id: string;
  name: string;
  template: string;
  variables: string[];
  category: 'creative' | 'analytical' | 'code' | 'visual' | 'general';
  quality: number;
}

export interface OptimizationResult {
  original: string;
  optimized: string;
  score: number;
  changes: string[];
  tokensSaved: number;
}

export class PromptOptimizerEngine {
  private templates: Map<string, PromptTemplate> = new Map();
  private history: OptimizationResult[] = [];
  private maxHistory = 100;

  constructor() {
    this.initializeDefaults();
  }

  private initializeDefaults() {
    const defaults: PromptTemplate[] = [
      {
        id: 'cot-basic',
        name: 'Basic Chain of Thought',
        template: 'Think step by step. {prompt}\n\nStep-by-step reasoning:\n1. ',
        variables: ['prompt'],
        category: 'analytical',
        quality: 0.85
      },
      {
        id: 'creative-enhance',
        name: 'Creative Enhancement',
        template: 'You are a creative director with dark romantic aesthetics. Expand this concept with sensory details, symbolism, and emotional depth: {prompt}',
        variables: ['prompt'],
        category: 'creative',
        quality: 0.9
      },
      {
        id: 'code-precise',
        name: 'Precise Code Generation',
        template: 'Generate production-ready TypeScript code for: {prompt}\nRequirements: type safety, error handling, comments for complex logic.\nCode:',
        variables: ['prompt'],
        category: 'code',
        quality: 0.88
      }
    ];
    defaults.forEach(t => this.templates.set(t.id, t));
  }

  addTemplate(template: PromptTemplate): void {
    this.templates.set(template.id, template);
  }

  getTemplate(id: string): PromptTemplate | undefined {
    return this.templates.get(id);
  }

  listTemplates(category?: string): PromptTemplate[] {
    return Array.from(this.templates.values()).filter(t => !category || t.category === category);
  }

  optimize(prompt: string, options: {
    useCoT?: boolean;
    maxLength?: number;
    style?: 'concise' | 'detailed' | 'creative';
    examples?: string[];
  } = {}): OptimizationResult {
    let optimized = prompt.trim();
    const changes: string[] = [];
    const originalLength = optimized.length;

    const redundancies = [
      /please /gi, /could you /gi, /i want you to /gi, /can you /gi
    ];
    for (const re of redundancies) {
      if (re.test(optimized)) {
        optimized = optimized.replace(re, '');
        changes.push('Removed polite filler');
      }
    }

    if (options.style === 'concise') {
      optimized = this.makeConcise(optimized);
      changes.push('Applied concise style');
    } else if (options.style === 'creative') {
      optimized = this.enhanceCreative(optimized);
      changes.push('Enhanced creative language');
    }

    if (options.useCoT) {
      optimized = `Think carefully step by step before answering.\n\n${optimized}\n\nReasoning:`;
      changes.push('Added chain-of-thought structure');
    }

    if (options.examples && options.examples.length > 0) {
      const exampleText = options.examples.map((ex, i) => `Example ${i + 1}: ${ex}`).join('\n');
      optimized = `${exampleText}\n\nNow: ${optimized}`;
      changes.push(`Added ${options.examples.length} few-shot examples`);
    }

    if (options.maxLength && optimized.length > options.maxLength) {
      optimized = optimized.slice(0, options.maxLength - 3) + '...';
      changes.push('Truncated to max length');
    }

    const score = this.scorePrompt(optimized);
    const result: OptimizationResult = {
      original: prompt,
      optimized,
      score,
      changes,
      tokensSaved: Math.max(0, Math.floor((originalLength - optimized.length) / 4))
    };

    this.history.unshift(result);
    if (this.history.length > this.maxHistory) {
      this.history.pop();
    }

    return result;
  }

  private makeConcise(text: string): string {
    return text
      .replace(/\b(very|really|quite|extremely)\s+/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private enhanceCreative(text: string): string {
    const enhancements = [
      'with vivid imagery',
      'evoking the atmosphere of neglected archives',
      'in the style of dark romanticism'
    ];
    return `${text} ${enhancements[Math.floor(Math.random() * enhancements.length)]}`;
  }

  private scorePrompt(prompt: string): number {
    let score = 0.5;
    if (prompt.length > 50 && prompt.length < 2000) score += 0.1;
    if (/step by step|reason|think/i.test(prompt)) score += 0.15;
    if (prompt.split('\n').length > 2) score += 0.05;
    if (!/please|could you/i.test(prompt)) score += 0.1;
    return Math.min(1, score);
  }

  getHistory(limit = 10): OptimizationResult[] {
    return this.history.slice(0, limit);
  }

  clearHistory(): void {
    this.history = [];
  }

  optimizeBatch(prompts: string[], options = {}): OptimizationResult[] {
    return prompts.map(p => this.optimize(p, options));
  }

  expandTemplate(templateId: string, vars: Record<string, string>): string {
    const template = this.templates.get(templateId);
    if (!template) throw new Error(`Template ${templateId} not found`);
    let result = template.template;
    for (const [key, value] of Object.entries(vars)) {
      result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
    }
    return result;
  }

  analyzeComplexity(prompt: string): { tokens: number; sentences: number; complexity: 'low' | 'medium' | 'high' } {
    const tokens = Math.ceil(prompt.length / 4);
    const sentences = prompt.split(/[.!?]+/).filter(s => s.trim()).length;
    let complexity: 'low' | 'medium' | 'high' = 'low';
    if (tokens > 500 || sentences > 10) complexity = 'high';
    else if (tokens > 150 || sentences > 4) complexity = 'medium';
    return { tokens, sentences, complexity };
  }
}

export default PromptOptimizerEngine;
