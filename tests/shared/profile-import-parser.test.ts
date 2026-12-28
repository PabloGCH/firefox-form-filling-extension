import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/shared/errors';
import {
  MAX_PROFILE_IMPORT_BYTES,
  ProfileImportParser,
} from '../../src/shared/ProfileImportParser';

const parser = new ProfileImportParser();

function validationError(content: string): AppError {
  try {
    parser.parse(content);
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error('Expected profile import validation to fail.');
}

function bundle(value: unknown): string {
  return JSON.stringify(value);
}

describe('ProfileImportParser', () => {
  it('parses the documented profile bundle and maps the openai provider alias', () => {
    const result = parser.parse(
      bundle({
        activeModel: 'Gemini',
        models: [
          {
            name: 'Gemini',
            provider: 'openai',
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
            model: 'gemini-3.5-flash',
            apiKey: 'test-import-key',
          },
        ],
      }),
    );

    expect(result).toEqual({
      activeModel: 'Gemini',
      models: [
        {
          name: 'Gemini',
          provider: 'openai-compatible',
          modelId: 'gemini-3.5-flash',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
          apiKey: 'test-import-key',
        },
      ],
    });
  });

  it('accepts provider aliases, optional active model, and keyless local profiles', () => {
    const result = parser.parse(
      bundle({
        models: [
          { name: ' Local ', provider: 'openai-compatible', baseUrl: 'http://localhost:11434/v1/', model: ' llama3.2 ' },
          { name: 'Native', provider: 'gemini', model: 'gemini-2.5-flash', apiKey: ' gem-key ' },
        ],
      }),
    );

    expect(result).toEqual({
      models: [
        {
          name: 'Local',
          provider: 'openai-compatible',
          modelId: 'llama3.2',
          baseUrl: 'http://localhost:11434/v1',
        },
        {
          name: 'Native',
          provider: 'gemini',
          modelId: 'gemini-2.5-flash',
          apiKey: 'gem-key',
        },
      ],
    });
    expect('activeModel' in result).toBe(false);

    const active = parser.parse(
      bundle({
        activeModel: ' native ',
        models: [{ name: 'Native', provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'k' }],
      }),
    );
    expect(active.activeModel).toBe('native');
  });

  it('rejects malformed JSON, non-object roots, empty models, and unknown properties', () => {
    expect(validationError('{').fieldErrors?.content).toContain('valid JSON');
    expect(validationError('[]').fieldErrors?.content).toContain('JSON object');
    expect(validationError(bundle({ models: [] })).fieldErrors?.models).toContain(
      'non-empty array',
    );
    expect(validationError(bundle({ models: 'nope' })).fieldErrors?.models).toBeTruthy();
    const unknown = validationError(
      bundle({ extra: true, models: [{ name: 'A', provider: 'gemini', model: 'm', apiKey: 'k', other: 1 }] }),
    );
    expect(unknown.fieldErrors?.extra).toBeTruthy();
    expect(unknown.fieldErrors?.['models[0].other']).toBeTruthy();
  });

  it('rejects malformed fields, unsupported providers, and duplicate names', () => {
    expect(
      validationError(bundle({ activeModel: 42, models: [{ name: 'A', provider: 'gemini', model: 'm', apiKey: 'k' }] }))
        .fieldErrors?.activeModel,
    ).toBeTruthy();
    expect(validationError(bundle({ models: ['nope'] })).fieldErrors?.['models[0]']).toBeTruthy();
    expect(
      validationError(bundle({ models: [{ name: 'A', provider: 'gemini', model: 'm', apiKey: 7 }] }))
        .fieldErrors?.['models[0].apiKey'],
    ).toBeTruthy();
    expect(
      validationError(bundle({ models: [{ name: 'A', provider: 'other', model: 'm' }] }))
        .fieldErrors?.['models[0].provider'],
    ).toBeTruthy();
    expect(
      validationError(bundle({ models: [{ name: 'A', provider: 'gemini', model: '', apiKey: 'k' }] }))
        .fieldErrors?.['models[0].model'],
    ).toBeTruthy();

    const duplicate = validationError(
      bundle({
        models: [
          { name: 'Same', provider: 'gemini', model: 'm', apiKey: 'k' },
          { name: ' same ', provider: 'gemini', model: 'm2', apiKey: 'k2' },
        ],
      }),
    );
    expect(duplicate.fieldErrors?.['models[1].name']).toContain('already exists');
  });

  it('rejects insecure endpoints, missing Gemini keys, and unknown active models without leaking keys', () => {
    const insecure = validationError(
      bundle({
        models: [
          {
            name: 'Remote',
            provider: 'openai',
            baseUrl: 'http://models.example.com/v1',
            model: 'm',
            apiKey: 'should-not-leak-key',
          },
        ],
      }),
    );
    expect(insecure.fieldErrors?.['models[0].baseUrl']).toContain('Plain HTTP');
    expect(JSON.stringify(insecure.toPayload())).not.toContain('should-not-leak-key');

    const missingKey = validationError(
      bundle({ models: [{ name: 'Gemini', provider: 'gemini', model: 'm' }] }),
    );
    expect(missingKey.fieldErrors?.['models[0].apiKey']).toContain('required');

    const unknownActive = validationError(
      bundle({
        activeModel: 'Missing',
        models: [{ name: 'Known', provider: 'gemini', model: 'm', apiKey: 'k' }],
      }),
    );
    expect(unknownActive.fieldErrors?.activeModel).toContain('must match');
  });

  it('rejects files larger than the 1 MiB import limit', () => {
    const content = ' '.repeat(MAX_PROFILE_IMPORT_BYTES + 1);
    expect(validationError(content).fieldErrors?.content).toContain('1 MiB');
  });
});
