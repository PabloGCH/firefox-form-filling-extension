import type { ModelProfile, ProviderType } from './contracts';

export type UrlValidationResult =
  | { ok: true; url: URL }
  | { ok: false; message: string };

export class EndpointPolicy {
  static readonly GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';

  resolveBaseUrl(provider: ProviderType, baseUrl?: string): string {
    if (provider === 'gemini') {
      return EndpointPolicy.GEMINI_BASE_URL;
    }
    return this.normalizeBaseUrl(baseUrl ?? '');
  }

  resolveProfileBaseUrl(profile: Pick<ModelProfile, 'provider' | 'baseUrl'>): string {
    return this.resolveBaseUrl(profile.provider, profile.baseUrl);
  }

  normalizeBaseUrl(baseUrl: string): string {
    return baseUrl.trim().replace(/\/+$/, '');
  }

  validateBaseUrl(baseUrl: string): UrlValidationResult {
    const trimmed = baseUrl.trim();
    if (!trimmed) {
      return { ok: false, message: 'Base URL is required for OpenAI-compatible profiles.' };
    }

    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return { ok: false, message: 'Enter an absolute URL including http:// or https://.' };
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { ok: false, message: 'Use an http:// or https:// URL.' };
    }
    if (url.username || url.password) {
      return { ok: false, message: 'Do not include credentials in the base URL.' };
    }
    if (url.protocol === 'http:' && !this.isLoopbackHost(url.hostname)) {
      return {
        ok: false,
        message: 'Plain HTTP is only allowed for localhost, 127.0.0.1, or ::1.',
      };
    }

    return { ok: true, url };
  }

  isLoopbackHost(hostname: string): boolean {
    const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1';
  }
}
