/**
 * CalibrationEngine for Amienigma LLM
 * Handles model calibration, temperature tuning, and response quality scoring.
 * 2026-12-02 daily code addition.
 */

export interface CalibrationParams {
  temperature: number;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  maxTokens: number;
}

export class CalibrationEngine {
  private params: CalibrationParams;
  private history: CalibrationParams[] = [];
  private scores: number[] = [];

  constructor() {
    this.params = {
      temperature: 0.7,
      topP: 0.9,
      frequencyPenalty: 0.0,
      presencePenalty: 0.0,
      maxTokens: 2048
    };
  }

  setTemperature(temp: number) {
    this.params.temperature = Math.max(0, Math.min(2, temp));
    this.history.push({ ...this.params });
  }

  setTopP(topP: number) {
    this.params.topP = Math.max(0, Math.min(1, topP));
  }

  setFrequencyPenalty(penalty: number) {
    this.params.frequencyPenalty = Math.max(-2, Math.min(2, penalty));
  }

  setPresencePenalty(penalty: number) {
    this.params.presencePenalty = Math.max(-2, Math.min(2, penalty));
  }

  setMaxTokens(tokens: number) {
    this.params.maxTokens = Math.max(1, Math.min(8192, tokens));
  }

  getParams(): CalibrationParams {
    return { ...this.params };
  }

  calibrateFromFeedback(score: number) {
    this.scores.push(score);
    if (score < 0.5) {
      this.setTemperature(this.params.temperature * 0.9);
    } else if (score > 0.8) {
      this.setTemperature(this.params.temperature * 1.05);
    }
  }

  getAverageScore(): number {
    if (this.scores.length === 0) return 0;
    return this.scores.reduce((a, b) => a + b, 0) / this.scores.length;
  }

  reset() {
    this.params = {
      temperature: 0.7,
      topP: 0.9,
      frequencyPenalty: 0.0,
      presencePenalty: 0.0,
      maxTokens: 2048
    };
    this.history = [];
    this.scores = [];
  }

  exportHistory() {
    return this.history;
  }

  // Additional methods for expansion
  suggestParams(taskType: string): CalibrationParams {
    switch (taskType) {
      case 'creative':
        return { ...this.params, temperature: 1.2, topP: 0.95 };
      case 'precise':
        return { ...this.params, temperature: 0.3, topP: 0.7 };
      case 'balanced':
      default:
        return this.params;
    }
  }

  applySuggested(taskType: string) {
    this.params = this.suggestParams(taskType);
  }

  getHistoryLength() {
    return this.history.length;
  }

  clearScores() {
    this.scores = [];
  }

  logState() {
    console.log('Calibration:', this.getParams(), 'Avg score:', this.getAverageScore());
  }
}

export const DEFAULT_CALIBRATION: CalibrationParams = {
  temperature: 0.7,
  topP: 0.9,
  frequencyPenalty: 0,
  presencePenalty: 0,
  maxTokens: 2048
};
