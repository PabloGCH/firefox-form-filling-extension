import { describe, expect, it } from 'vitest';
import { EndpointPolicy } from '../../src/shared/EndpointPolicy';
import { ProfileValidator } from '../../src/shared/ProfileValidator';
import type { ModelProfile, SaveProfileInput } from '../../src/shared/contracts';

const policy = new EndpointPolicy();
const validator = new ProfileValidator(policy);

const existingProfile: ModelProfile = {
  id: 'p1',
  name: 'Work Gemini',
  provider: 'gemini',
  modelId: 'gemini-2.5-flash',
  hasApiKey: true,
};

function input(overrides: Partial<SaveProfileInput> = {}): SaveProfileInput {
  return {
    name: 'Local model',
    provider: 'openai-compatible',
    modelId: 'qwen2.5',
    baseUrl: 'http://localhost:11434/v1',
    ...overrides,
  };
}

describe('EndpointPolicy', () => {
  it('uses the fixed Gemini endpoint and normalizes OpenAI base URLs', () => {
    expect(policy.resolveBaseUrl('gemini')).toBe('https://generativelanguage.googleapis.com');
    expect(policy.resolveBaseUrl('openai-compatible', ' http://localhost:11434/v1/// ')).toBe(
      'http://localhost:11434/v1',
    );
  });

  it('accepts loopback HTTP endpoints for all supported loopback hosts', () => {
    for (const baseUrl of [
      'http://localhost:11434/v1',
      'http://127.0.0.1:8080/v1',
      'http://[::1]:11434/v1',
    ]) {
      const result = policy.validateBaseUrl(baseUrl);
      expect(result.ok).toBe(true);
    }
  });

  it('accepts remote HTTPS and rejects remote HTTP or non-HTTP schemes', () => {
    expect(policy.validateBaseUrl('https://models.example.com/v1').ok).toBe(true);

    const insecure = policy.validateBaseUrl('http://models.example.com/v1');
    expect(insecure.ok).toBe(false);
    if (!insecure.ok) {
      expect(insecure.message).toContain('Plain HTTP');
    }

    expect(policy.validateBaseUrl('ftp://localhost/v1').ok).toBe(false);
    expect(policy.validateBaseUrl('not-a-url').ok).toBe(false);
    expect(policy.validateBaseUrl('https://user:pass@example.com/v1').ok).toBe(false);
    expect(policy.validateBaseUrl('').ok).toBe(false);
  });
});

describe('ProfileValidator', () => {
  it('accepts Gemini with a key and rejects Gemini without a key', () => {
    const valid = validator.validate(
      input({ provider: 'gemini', baseUrl: undefined, apiKey: 'secret-key' }),
      [],
      false,
    );
    expect(valid.ok).toBe(true);

    const missing = validator.validate(
      input({ provider: 'gemini', baseUrl: undefined, apiKey: '  ' }),
      [],
      false,
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.fieldErrors.apiKey).toContain('required');
    }
  });

  it('allows an existing key to be preserved when editing Gemini', () => {
    const result = validator.validate(
      input({ id: 'p1', name: 'Work Gemini', provider: 'gemini', modelId: 'gemini-2.5-pro' }),
      [existingProfile],
      true,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.apiKey).toBeUndefined();
      expect(result.value.baseUrl).toBeUndefined();
    }
  });

  it('accepts a local OpenAI-compatible profile without a key', () => {
    const result = validator.validate(input(), [], false);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.baseUrl).toBe('http://localhost:11434/v1');
      expect(result.value.apiKey).toBeUndefined();
    }
  });

  it('rejects insecure remote endpoints with a field error', () => {
    const result = validator.validate(input({ baseUrl: 'http://remote.example.com/v1' }), [], false);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.baseUrl).toBeTruthy();
    }
  });

  it('rejects duplicate display names case-insensitively unless editing the same profile', () => {
    const duplicate = validator.validate(input({ name: '  work gemini ' }), [existingProfile], false);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.fieldErrors.name).toContain('already exists');
    }

    const sameProfile = validator.validate(
      input({ id: 'p1', name: 'WORK GEMINI', provider: 'gemini', apiKey: 'key' }),
      [existingProfile],
      true,
    );
    expect(sameProfile.ok).toBe(true);
  });

  it('reports missing name, model id, provider, and base URL', () => {
    const result = validator.validate(
      {
        name: '',
        provider: 'other' as SaveProfileInput['provider'],
        modelId: '',
        baseUrl: '',
      },
      [],
      false,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.name).toBeTruthy();
      expect(result.fieldErrors.provider).toBeTruthy();
      expect(result.fieldErrors.modelId).toBeTruthy();
    }

    const missingBase = validator.validate(input({ baseUrl: '' }), [], false);
    expect(missingBase.ok).toBe(false);
    if (!missingBase.ok) {
      expect(missingBase.fieldErrors.baseUrl).toBeTruthy();
    }
  });
});
