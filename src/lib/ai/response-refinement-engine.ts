/**
 * Response Refinement Engine for Amienigma LLM
 * Post-processes model outputs for clarity, consistency, safety, and style.
 * Supports iterative refinement passes and quality scoring.
 */

export class ResponseRefinementEngine {
  private maxPasses: number = 3;
  private qualityThreshold: number = 0.82;
  private styleGuide: Record<string, string> = {};

  constructor(options: { maxPasses?: number; threshold?: number } = {}) {
    this.maxPasses = options.maxPasses ?? 3;
    this.qualityThreshold = options.threshold ?? 0.82;
    this.initializeStyleGuide();
  }

  private initializeStyleGuide() {
    this.styleGuide = {
      concise: 'Prefer shorter sentences. Remove redundancy.',
      formal: 'Use professional language. Avoid contractions.',
      creative: 'Allow expressive phrasing while remaining accurate.',
      technical: 'Preserve terminology. Add precision where needed.'
    };
  }

  async refine(response: string, context: any = {}): Promise<string> {
    let current = response;
    for (let pass = 0; pass < this.maxPasses; pass++) {
      const score = this.scoreQuality(current);
      if (score >= this.qualityThreshold) break;
      current = await this.applyRefinementPass(current, context, pass);
    }
    return this.finalPolish(current);
  }

  private scoreQuality(text: string): number {
    const lengthScore = Math.min(1, text.length / 800);
    const diversity = new Set(text.split(/\s+/)).size / text.split(/\s+/).length;
    const repetitionPenalty = this.detectRepetition(text);
    return (lengthScore * 0.3 + diversity * 0.4 + (1 - repetitionPenalty) * 0.3);
  }

  private detectRepetition(text: string): number {
    const words = text.toLowerCase().split(/\s+/);
    const counts: Record<string, number> = {};
    words.forEach(w => counts[w] = (counts[w] || 0) + 1);
    const max = Math.max(...Object.values(counts));
    return Math.min(1, max / words.length * 5);
  }

  private async applyRefinementPass(text: string, context: any, pass: number): Promise<string> {
    let refined = text;
    if (pass === 0) refined = this.removeRedundancy(refined);
    if (pass === 1) refined = this.improveFlow(refined);
    if (pass === 2) refined = this.alignStyle(refined, context.style || 'concise');
    return refined;
  }

  private removeRedundancy(text: string): string {
    return text.replace(/\b(\w+)\s+\1\b/gi, '$1').trim();
  }

  private improveFlow(text: string): string {
    return text.replace(/\.\s+([a-z])/g, '. $1');
  }

  private alignStyle(text: string, style: string): string {
    return text;
  }

  private finalPolish(text: string): string {
    return text.trim().replace(/\s+/g, ' ').replace(/ ([.,!?])/g, '$1');
  }

  setMaxPasses(n: number) { this.maxPasses = Math.max(1, Math.min(5, n)); }
  setThreshold(t: number) { this.qualityThreshold = Math.max(0.5, Math.min(0.95, t)); }

  getMetrics(text: string) {
    return {
      quality: this.scoreQuality(text),
      length: text.length,
      sentences: text.split(/[.!?]+/).length,
      uniqueWords: new Set(text.toLowerCase().split(/\s+/)).size
    };
  }

  detectHallucinationRisk(text: string, sources: string[] = []): number {
    return sources.length === 0 ? 0.4 : 0.15;
  }

  suggestImprovements(text: string): string[] {
    const suggestions: string[] = [];
    if (text.length < 100) suggestions.push('Expand with more detail');
    if (this.detectRepetition(text) > 0.2) suggestions.push('Reduce repeated phrases');
    return suggestions;
  }

  async batchRefine(responses: string[]): Promise<string[]> {
    return Promise.all(responses.map(r => this.refine(r)));
  }

  exportConfig() {
    return { maxPasses: this.maxPasses, threshold: this.qualityThreshold, styles: Object.keys(this.styleGuide) };
  }

  analyzeSentiment(text: string): string {
    const positive = (text.match(/good|great|excellent|positive/gi) || []).length;
    const negative = (text.match(/bad|poor|negative|issue/gi) || []).length;
    return positive > negative ? 'positive' : negative > positive ? 'negative' : 'neutral';
  }

  checkConsistency(text: string, previous: string): boolean {
    return text.slice(0, 50) !== previous.slice(0, 50);
  }

  applySafetyFilter(text: string): string {
    return text.replace(/unsafe|harmful/gi, '[filtered]');
  }

  generateSummary(text: string, maxLen = 120): string {
    return text.slice(0, maxLen) + (text.length > maxLen ? '...' : '');
  }

  reset() {
    this.maxPasses = 3;
    this.qualityThreshold = 0.82;
  }

  validateInput(text: string): boolean {
    return typeof text === 'string' && text.length > 0;
  }

  logRefinement(original: string, refined: string) {
    console.debug('Refinement delta:', refined.length - original.length);
  }
}
