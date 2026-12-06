/**
 * AI Gateway display helpers: turns a provider id from an AI response into a readable badge.
 */

export class AIGatewayService {
  /**
   * Format provider string into user-friendly display badge
   */
  static formatProviderBadge(provider: string): string {
    const p = provider.toUpperCase();
    if (p.includes('GEMINI')) return 'Google Gemini';
    if (p.includes('OPENAI')) return 'OpenAI';
    if (p.includes('HUGGINGFACE')) return 'Hugging Face';
    if (p.includes('LOCAL')) return 'Local model';
    if (p.includes('MOCK')) return 'Development mock (not real AI)';
    if (p.includes('SEMANTIC') || p.includes('INTELLIGENCE') || p.includes('RULE') || p.includes('PIPELINE')) return 'SkillBridge rule engine';
    return provider || 'AI Gateway';
  }
}
