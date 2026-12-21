/**
 * PromptVersioningEngine - Track, version, and rollback prompt templates
 * for Amienigma LLM. Supports branching, A/B testing, and performance metrics.
 * 
 * @module PromptVersioningEngine
 * @version 1.0.0
 * @date 2026-12-20
 */

export interface PromptVersion {
  id: string;
  version: number;
  content: string;
  author: string;
  timestamp: Date;
  metrics: {
    usageCount: number;
    avgLatency: number;
    successRate: number;
    userRating: number;
  };
  parentId?: string;
  branch?: string;
  tags: string[];
}

export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  currentVersion: number;
  versions: PromptVersion[];
  createdAt: Date;
  updatedAt: Date;
}

export class PromptVersioningEngine {
  private templates = new Map<string, PromptTemplate>();
  private versionHistory = new Map<string, PromptVersion[]>();
  private activeBranches = new Map<string, string>(); // templateId -> branch

  constructor(private storageKey = 'amienigma-prompts') {
    this.loadFromStorage();
  }

  createTemplate(name: string, content: string, description = '', author = 'system'): PromptTemplate {
    const id = this.generateId();
    const version: PromptVersion = {
      id: this.generateId(),
      version: 1,
      content,
      author,
      timestamp: new Date(),
      metrics: { usageCount: 0, avgLatency: 0, successRate: 1, userRating: 0 },
      tags: []
    };

    const template: PromptTemplate = {
      id,
      name,
      description,
      currentVersion: 1,
      versions: [version],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    this.templates.set(id, template);
    this.versionHistory.set(id, [version]);
    this.saveToStorage();
    return template;
  }

  createVersion(templateId: string, content: string, author: string, branch?: string): PromptVersion | null {
    const template = this.templates.get(templateId);
    if (!template) return null;

    const newVersion: PromptVersion = {
      id: this.generateId(),
      version: template.currentVersion + 1,
      content,
      author,
      timestamp: new Date(),
      metrics: { usageCount: 0, avgLatency: 0, successRate: 1, userRating: 0 },
      parentId: template.versions[template.versions.length - 1]?.id,
      branch: branch || this.activeBranches.get(templateId) || 'main',
      tags: []
    };

    template.versions.push(newVersion);
    template.currentVersion = newVersion.version;
    template.updatedAt = new Date();
    this.versionHistory.get(templateId)?.push(newVersion);
    this.saveToStorage();
    return newVersion;
  }

  rollback(templateId: string, versionNumber: number): boolean {
    const template = this.templates.get(templateId);
    if (!template) return false;
    const target = template.versions.find(v => v.version === versionNumber);
    if (!target) return false;

    // Create new version that is a copy of the target
    return !!this.createVersion(templateId, target.content, 'rollback', target.branch);
  }

  getVersion(templateId: string, version?: number): PromptVersion | null {
    const template = this.templates.get(templateId);
    if (!template) return null;
    if (version === undefined) return template.versions[template.versions.length - 1];
    return template.versions.find(v => v.version === version) || null;
  }

  recordUsage(templateId: string, version: number, latency: number, success: boolean, rating?: number) {
    const template = this.templates.get(templateId);
    if (!template) return;
    const ver = template.versions.find(v => v.version === version);
    if (!ver) return;

    ver.metrics.usageCount++;
    ver.metrics.avgLatency = (ver.metrics.avgLatency * (ver.metrics.usageCount - 1) + latency) / ver.metrics.usageCount;
    ver.metrics.successRate = (ver.metrics.successRate * (ver.metrics.usageCount - 1) + (success ? 1 : 0)) / ver.metrics.usageCount;
    if (rating !== undefined) {
      ver.metrics.userRating = (ver.metrics.userRating * (ver.metrics.usageCount - 1) + rating) / ver.metrics.usageCount;
    }
    this.saveToStorage();
  }

  createBranch(templateId: string, branchName: string, fromVersion?: number): boolean {
    const template = this.templates.get(templateId);
    if (!template) return false;
    this.activeBranches.set(templateId, branchName);
    const source = fromVersion ? this.getVersion(templateId, fromVersion) : this.getVersion(templateId);
    if (source) {
      this.createVersion(templateId, source.content, 'branch-start', branchName);
    }
    return true;
  }

  compareVersions(templateId: string, v1: number, v2: number): { added: string[], removed: string[], changed: boolean } {
    const ver1 = this.getVersion(templateId, v1);
    const ver2 = this.getVersion(templateId, v2);
    if (!ver1 || !ver2) return { added: [], removed: [], changed: false };

    const lines1 = ver1.content.split('\n');
    const lines2 = ver2.content.split('\n');
    const set1 = new Set(lines1);
    const set2 = new Set(lines2);

    const added = lines2.filter(l => !set1.has(l));
    const removed = lines1.filter(l => !set2.has(l));
    return { added, removed, changed: added.length > 0 || removed.length > 0 };
  }

  getBestPerforming(templateId: string): PromptVersion | null {
    const template = this.templates.get(templateId);
    if (!template || template.versions.length === 0) return null;
    return template.versions.reduce((best, current) => 
      (current.metrics.successRate * current.metrics.userRating) > (best.metrics.successRate * best.metrics.userRating) ? current : best
    );
  }

  searchTemplates(query: string): PromptTemplate[] {
    const q = query.toLowerCase();
    return Array.from(this.templates.values()).filter(t => 
      t.name.toLowerCase().includes(q) || 
      t.description.toLowerCase().includes(q) ||
      t.versions.some(v => v.content.toLowerCase().includes(q))
    );
  }

  exportTemplate(templateId: string): string {
    const template = this.templates.get(templateId);
    return template ? JSON.stringify(template, null, 2) : '';
  }

  importTemplate(json: string): PromptTemplate | null {
    try {
      const data = JSON.parse(json);
      data.createdAt = new Date(data.createdAt);
      data.updatedAt = new Date(data.updatedAt);
      data.versions.forEach((v: any) => v.timestamp = new Date(v.timestamp));
      this.templates.set(data.id, data);
      this.saveToStorage();
      return data;
    } catch {
      return null;
    }
  }

  private generateId(): string {
    return 'pv_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  private saveToStorage() {
    if (typeof localStorage !== 'undefined') {
      const data = Array.from(this.templates.entries());
      localStorage.setItem(this.storageKey, JSON.stringify(data));
    }
  }

  private loadFromStorage() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const data = JSON.parse(raw);
        data.forEach(([id, template]: [string, any]) => {
          template.createdAt = new Date(template.createdAt);
          template.updatedAt = new Date(template.updatedAt);
          template.versions.forEach((v: any) => v.timestamp = new Date(v.timestamp));
          this.templates.set(id, template);
        });
      }
    } catch (e) {
      console.warn('Failed to load prompt versions', e);
    }
  }

  listTemplates(): PromptTemplate[] {
    return Array.from(this.templates.values());
  }

  getStats(): { totalTemplates: number; totalVersions: number; avgVersionsPerTemplate: number } {
    const templates = this.listTemplates();
    const totalVersions = templates.reduce((sum, t) => sum + t.versions.length, 0);
    return {
      totalTemplates: templates.length,
      totalVersions,
      avgVersionsPerTemplate: templates.length ? totalVersions / templates.length : 0
    };
  }
}

// Singleton instance
export const promptVersioning = new PromptVersioningEngine();

// Helper to wrap prompts with versioning
export function versionedPrompt(templateId: string, variables: Record<string, string> = {}): string {
  const version = promptVersioning.getVersion(templateId);
  if (!version) return '';
  let content = version.content;
  for (const [key, value] of Object.entries(variables)) {
    content = content.replace(new RegExp(`{{${key}}}`, 'g'), value);
  }
  return content;
}

export default PromptVersioningEngine;
