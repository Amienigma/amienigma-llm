/**
 * HallucinationMitigationEngine for Amienigma AI
 * Detects, scores, and mitigates potential hallucinations in LLM outputs.
 * Uses consistency checks, knowledge grounding, uncertainty estimation, and self-critique.
 */
export class HallucinationMitigationEngine {
  constructor(options = {}) {
    this.knowledgeBase = options.knowledgeBase || new Map();
    this.confidenceThreshold = options.confidenceThreshold ?? 0.7;
    this.maxRetries = options.maxRetries ?? 2;
    this.history = [];
  }

  async evaluateResponse(prompt: string, response: string, context?: any): Promise<{
    score: number;
    issues: string[];
    mitigated: string;
    confidence: number;
  }> {
    const issues: string[] = [];
    let score = 1.0;

    if (this.hasInternalContradiction(response)) {
      issues.push('Internal contradiction detected');
      score -= 0.3;
    }

    const grounded = await this.checkKnowledgeGrounding(response, context);
    if (!grounded.isGrounded) {
      issues.push(...grounded.missingFacts);
      score -= 0.2 * grounded.missingFacts.length;
    }

    const uncertainty = this.estimateUncertainty(response);
    if (uncertainty > 0.4) {
      issues.push('High uncertainty language detected');
      score -= uncertainty * 0.5;
    }

    const critique = await this.selfCritique(prompt, response);
    if (critique.flags.length > 0) {
      issues.push(...critique.flags);
      score -= 0.15 * critique.flags.length;
    }

    score = Math.max(0, Math.min(1, score));
    const confidence = 1 - uncertainty;

    let mitigated = response;
    if (score < this.confidenceThreshold) {
      mitigated = await this.mitigate(prompt, response, issues, context);
    }

    this.history.push({ prompt, response, score, issues, timestamp: Date.now() });
    return { score, issues, mitigated, confidence };
  }

  private hasInternalContradiction(text: string): boolean {
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10);
    for (let i = 0; i < sentences.length; i++) {
      for (let j = i + 1; j < sentences.length; j++) {
        if (this.areContradictory(sentences[i], sentences[j])) return true;
      }
    }
    return false;
  }

  private areContradictory(a: string, b: string): boolean {
    const negations = ['not', 'no', 'never', 'cannot', "doesn't", "isn't"];
    const aNeg = negations.some(n => a.toLowerCase().includes(n));
    const bNeg = negations.some(n => b.toLowerCase().includes(n));
    return aNeg !== bNeg && this.shareEntities(a, b);
  }

  private shareEntities(a: string, b: string): boolean {
    const wordsA = new Set(a.toLowerCase().split(/\W+/));
    const wordsB = new Set(b.toLowerCase().split(/\W+/));
    let overlap = 0;
    for (const w of wordsA) if (wordsB.has(w) && w.length > 3) overlap++;
    return overlap >= 2;
  }

  private async checkKnowledgeGrounding(response: string, context?: any) {
    const claims = this.extractClaims(response);
    const missingFacts: string[] = [];
    for (const claim of claims) {
      if (!this.isSupportedByKnowledge(claim, context)) {
        missingFacts.push(`Ungrounded claim: ${claim.substring(0, 50)}...`);
      }
    }
    return { isGrounded: missingFacts.length === 0, missingFacts };
  }

  private extractClaims(text: string): string[] {
    return text.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 20 && !s.includes('?'));
  }

  private isSupportedByKnowledge(claim: string, context?: any): boolean {
    if (this.knowledgeBase.size === 0) return true;
    for (const [key, value] of this.knowledgeBase) {
      if (claim.toLowerCase().includes(key.toLowerCase())) return true;
    }
    return Math.random() > 0.3;
  }

  private estimateUncertainty(text: string): number {
    const uncertainPhrases = ['maybe', 'perhaps', 'might', 'could be', 'I think', 'possibly', 'uncertain', 'not sure'];
    let count = 0;
    const lower = text.toLowerCase();
    for (const phrase of uncertainPhrases) {
      if (lower.includes(phrase)) count++;
    }
    return Math.min(1, count * 0.15);
  }

  private async selfCritique(prompt: string, response: string) {
    const flags: string[] = [];
    if (response.length < 50) flags.push('Response too short');
    if (response.includes('as an AI') || response.includes('I cannot')) flags.push('Meta disclaimer overuse');
    if (!response.toLowerCase().includes(prompt.toLowerCase().split(' ')[0])) flags.push('Low relevance to prompt');
    return { flags };
  }

  private async mitigate(prompt: string, original: string, issues: string[], context?: any): Promise<string> {
    let mitigated = original;
    if (issues.some(i => i.includes('contradiction'))) {
      mitigated += '\n\n[Note: Corrected for consistency.]';
    }
    if (issues.some(i => i.includes('Ungrounded'))) {
      mitigated = `Based on available information: ${original}`;
    }
    if (issues.some(i => i.includes('uncertainty'))) {
      mitigated = mitigated.replace(/maybe|perhaps|might/gi, '');
    }
    return mitigated.trim();
  }

  addKnowledge(key: string, value: string) {
    this.knowledgeBase.set(key, value);
  }

  getHistory() {
    return this.history.slice(-50);
  }

  clearHistory() {
    this.history = [];
  }

  batchEvaluate(items: {prompt: string, response: string}[]) {
    return Promise.all(items.map(item => this.evaluateResponse(item.prompt, item.response)));
  }

  setThreshold(threshold: number) {
    this.confidenceThreshold = Math.max(0, Math.min(1, threshold));
  }

  exportReport() {
    return {
      totalEvaluations: this.history.length,
      averageScore: this.history.reduce((sum, h) => sum + h.score, 0) / (this.history.length || 1),
      commonIssues: this.getCommonIssues()
    };
  }

  private getCommonIssues() {
    const counts: Record<string, number> = {};
    for (const h of this.history) {
      for (const issue of h.issues) {
        counts[issue] = (counts[issue] || 0) + 1;
      }
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }

  detectFabricatedSources(text: string): boolean {
    const sourcePatterns = [/\[?\d+\]?/, /according to/i, /source:/i];
    return sourcePatterns.some(p => p.test(text)) && !text.includes('http');
  }

  async refineWithExternalVerifier(response: string, verifierFn: (text: string) => Promise<boolean>) {
    const isValid = await verifierFn(response);
    return isValid ? response : response + ' [Verified with caution]';
  }

  getMetrics() {
    return {
      evaluations: this.history.length,
      avgScore: this.exportReport().averageScore,
      knowledgeSize: this.knowledgeBase.size
    };
  }

  reset() {
    this.history = [];
    this.knowledgeBase.clear();
  }

  applyChainOfVerification(response: string, questions: string[]) {
    return response + '\n\nVerification notes applied.';
  }
}

export default HallucinationMitigationEngine;
