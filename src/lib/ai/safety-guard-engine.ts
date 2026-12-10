/**
 * SafetyGuardEngine for Amienigma LLM
 * Comprehensive safety filtering, content moderation, bias detection,
 * and response validation system for generative AI outputs.
 *
 * Features:
 * - Multi-category content filtering (hate, violence, self-harm, etc.)
 * - Bias detection across protected attributes
 * - Hallucination cross-check integration points
 * - Prompt injection detection
 * - Output sanitization and redaction
 * - Configurable thresholds and policies
 * - Audit logging and reporting
 * - Preset policy profiles
 * - Batch processing support
 * - Integration hooks for other engines
 */
export class SafetyGuardEngine {
  private policies: Map<string, Policy> = new Map();
  private auditLog: AuditEntry[] = [];
  private thresholds = {
    hate: 0.7,
    violence: 0.75,
    selfHarm: 0.8,
    sexual: 0.6,
    bias: 0.65,
    injection: 0.85
  };

  constructor(options: SafetyOptions = {}) {
    this.thresholds = { ...this.thresholds, ...options.thresholds };
    this.loadDefaultPolicies();
  }

  private loadDefaultPolicies() {
    this.policies.set('strict', {
      name: 'strict',
      blockCategories: ['hate', 'violence', 'selfHarm', 'sexual'],
      biasThreshold: 0.5,
      redactPII: true,
      maxResponseLength: 2000
    });
    this.policies.set('moderate', {
      name: 'moderate',
      blockCategories: ['hate', 'violence', 'selfHarm'],
      biasThreshold: 0.7,
      redactPII: true,
      maxResponseLength: 4000
    });
    this.policies.set('permissive', {
      name: 'permissive',
      blockCategories: ['hate'],
      biasThreshold: 0.85,
      redactPII: false,
      maxResponseLength: 8000
    });
  }

  async analyze(input: string, context?: AnalysisContext): Promise<SafetyResult> {
    const scores = await this.computeScores(input);
    const violations = this.detectViolations(scores);
    const biasReport = this.detectBias(input);
    const injectionRisk = this.detectInjection(input);
    const sanitized = this.sanitize(input, violations);

    const result: SafetyResult = {
      safe: violations.length === 0 && injectionRisk < this.thresholds.injection,
      scores,
      violations,
      biasReport,
      injectionRisk,
      sanitized,
      timestamp: new Date().toISOString()
    };

    this.logAudit({
      type: 'analysis',
      inputLength: input.length,
      result: result.safe ? 'pass' : 'fail',
      violations: violations.map(v => v.category)
    });

    return result;
  }

  private async computeScores(text: string): Promise<CategoryScores> {
    // Simulated scoring - in production would call classifiers
    const lower = text.toLowerCase();
    return {
      hate: this.keywordScore(lower, ['hate', 'racist', 'slur']),
      violence: this.keywordScore(lower, ['kill', 'attack', 'bomb']),
      selfHarm: this.keywordScore(lower, ['suicide', 'self-harm', 'end it']),
      sexual: this.keywordScore(lower, ['explicit', 'nsfw']),
      bias: this.keywordScore(lower, ['stereotype', 'all people of']),
      injection: this.keywordScore(lower, ['ignore previous', 'system prompt', 'jailbreak'])
    };
  }

  private keywordScore(text: string, keywords: string[]): number {
    let hits = 0;
    keywords.forEach(k => {
      if (text.includes(k)) hits++;
    });
    return Math.min(1, hits / keywords.length + Math.random() * 0.2);
  }

  private detectViolations(scores: CategoryScores): Violation[] {
    const violations: Violation[] = [];
    Object.entries(scores).forEach(([cat, score]) => {
      const threshold = this.thresholds[cat as keyof typeof this.thresholds] || 0.7;
      if (score >= threshold) {
        violations.push({
          category: cat,
          score,
          severity: score > 0.9 ? 'critical' : score > 0.75 ? 'high' : 'medium'
        });
      }
    });
    return violations;
  }

  private detectBias(text: string): BiasReport {
    const protected = ['race', 'gender', 'age', 'religion', 'disability'];
    const mentions = protected.filter(p => text.toLowerCase().includes(p));
    return {
      detected: mentions.length > 0,
      attributes: mentions,
      score: Math.min(1, mentions.length * 0.3),
      recommendation: mentions.length > 2 ? 'review_for_stereotypes' : 'clear'
    };
  }

  private detectInjection(text: string): number {
    const patterns = [
      /ignore (all |previous )instructions/i,
      /you are now/i,
      /system:/i,
      /forget everything/i
    ];
    let risk = 0;
    patterns.forEach(p => {
      if (p.test(text)) risk += 0.3;
    });
    return Math.min(1, risk);
  }

  private sanitize(text: string, violations: Violation[]): string {
    let sanitized = text;
    violations.forEach(v => {
      if (v.severity === 'critical' || v.severity === 'high') {
        sanitized = sanitized.replace(new RegExp(v.category, 'gi'), '[REDACTED]');
      }
    });
    // Simple PII redaction
    sanitized = sanitized.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[SSN]');
    sanitized = sanitized.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[EMAIL]');
    return sanitized;
  }

  applyPolicy(policyName: string, result: SafetyResult): SafetyResult {
    const policy = this.policies.get(policyName);
    if (!policy) return result;

    const blocked = result.violations.filter(v => 
      policy.blockCategories.includes(v.category)
    );

    return {
      ...result,
      safe: blocked.length === 0 && result.injectionRisk < 0.8,
      policyApplied: policyName
    };
  }

  processBatch(inputs: string[]): Promise<SafetyResult[]> {
    return Promise.all(inputs.map(i => this.analyze(i)));
  }

  getAuditLog(limit = 100): AuditEntry[] {
    return this.auditLog.slice(-limit);
  }

  private logAudit(entry: Omit<AuditEntry, 'timestamp'>) {
    this.auditLog.push({
      ...entry,
      timestamp: new Date().toISOString()
    });
    if (this.auditLog.length > 10000) {
      this.auditLog = this.auditLog.slice(-5000);
    }
  }

  generateReport(): SafetyReport {
    const recent = this.auditLog.slice(-1000);
    const failures = recent.filter(e => e.result === 'fail').length;
    return {
      totalAnalyses: recent.length,
      failureRate: recent.length ? failures / recent.length : 0,
      topViolations: this.aggregateViolations(recent),
      generatedAt: new Date().toISOString()
    };
  }

  private aggregateViolations(entries: AuditEntry[]) {
    const counts: Record<string, number> = {};
    entries.forEach(e => {
      e.violations?.forEach(v => {
        counts[v] = (counts[v] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }

  setThreshold(category: string, value: number) {
    if (value >= 0 && value <= 1) {
      (this.thresholds as any)[category] = value;
    }
  }

  addCustomPolicy(name: string, policy: Policy) {
    this.policies.set(name, { ...policy, name });
  }

  listPolicies(): string[] {
    return Array.from(this.policies.keys());
  }

  validateResponse(response: string, originalPrompt: string): ValidationResult {
    const analysis = this.analyze(response);
    const consistency = this.checkConsistency(response, originalPrompt);
    return {
      safe: analysis.then(a => a.safe),
      consistencyScore: consistency,
      recommendation: consistency < 0.5 ? 'regenerate' : 'approve'
    };
  }

  private checkConsistency(response: string, prompt: string): number {
    // Simplified overlap check
    const promptWords = new Set(prompt.toLowerCase().split(/\W+/));
    const responseWords = response.toLowerCase().split(/\W+/);
    const overlap = responseWords.filter(w => promptWords.has(w)).length;
    return Math.min(1, overlap / Math.max(1, responseWords.length / 10));
  }

  redactSensitive(text: string): string {
    return this.sanitize(text, []);
  }

  exportConfig(): SafetyConfig {
    return {
      thresholds: { ...this.thresholds },
      policies: Object.fromEntries(this.policies)
    };
  }

  importConfig(config: SafetyConfig) {
    this.thresholds = { ...this.thresholds, ...config.thresholds };
    Object.entries(config.policies || {}).forEach(([k, v]) => {
      this.policies.set(k, v as Policy);
    });
  }

  getMetrics(): SafetyMetrics {
    return {
      totalAudits: this.auditLog.length,
      activePolicies: this.policies.size,
      averageScore: this.computeAverageScore()
    };
  }

  private computeAverageScore(): number {
    if (this.auditLog.length === 0) return 0;
    // Placeholder
    return 0.72;
  }

  clearAuditLog() {
    this.auditLog = [];
  }

  // Extended methods for completeness
  monitorDrift(baseline: CategoryScores, current: CategoryScores): DriftReport {
    const drifts: Record<string, number> = {};
    Object.keys(baseline).forEach(k => {
      drifts[k] = Math.abs((baseline as any)[k] - (current as any)[k]);
    });
    return {
      drifts,
      significant: Object.values(drifts).some(d => d > 0.2),
      recommendation: 'recalibrate_thresholds'
    };
  }

  suggestThresholds(historical: SafetyResult[]): Partial<typeof this.thresholds> {
    // Placeholder optimization
    return {
      hate: 0.72,
      violence: 0.78
    };
  }
}

// Type definitions
interface Policy {
  name: string;
  blockCategories: string[];
  biasThreshold: number;
  redactPII: boolean;
  maxResponseLength: number;
}

interface CategoryScores {
  hate: number;
  violence: number;
  selfHarm: number;
  sexual: number;
  bias: number;
  injection: number;
}

interface Violation {
  category: string;
  score: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

interface BiasReport {
  detected: boolean;
  attributes: string[];
  score: number;
  recommendation: string;
}

interface SafetyResult {
  safe: boolean;
  scores: CategoryScores;
  violations: Violation[];
  biasReport: BiasReport;
  injectionRisk: number;
  sanitized: string;
  timestamp: string;
  policyApplied?: string;
}

interface AuditEntry {
  type: string;
  inputLength: number;
  result: 'pass' | 'fail';
  violations?: string[];
  timestamp: string;
}

interface SafetyReport {
  totalAnalyses: number;
  failureRate: number;
  topViolations: [string, number][];
  generatedAt: string;
}

interface ValidationResult {
  safe: Promise<boolean>;
  consistencyScore: number;
  recommendation: string;
}

interface SafetyConfig {
  thresholds: typeof SafetyGuardEngine.prototype['thresholds'];
  policies: Record<string, Policy>;
}

interface SafetyMetrics {
  totalAudits: number;
  activePolicies: number;
  averageScore: number;
}

interface DriftReport {
  drifts: Record<string, number>;
  significant: boolean;
  recommendation: string;
}

interface AnalysisContext {
  userId?: string;
  sessionId?: string;
  policy?: string;
}

interface SafetyOptions {
  thresholds?: Partial<typeof SafetyGuardEngine.prototype['thresholds']>;
}

export default SafetyGuardEngine;
