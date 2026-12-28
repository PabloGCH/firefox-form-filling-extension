export type ErrorCode =
  | 'invalid-request'
  | 'validation'
  | 'not-found'
  | 'not-configured'
  | 'busy'
  | 'selection-invalid'
  | 'network'
  | 'timeout'
  | 'auth'
  | 'http'
  | 'parse'
  | 'storage'
  | 'unknown';

export interface ErrorPayload {
  code: ErrorCode;
  message: string;
  fieldErrors?: Record<string, string>;
  details?: Record<string, string>;
}

export interface AppErrorOptions {
  fieldErrors?: Record<string, string>;
  details?: Record<string, string>;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly fieldErrors?: Record<string, string>;
  readonly details?: Record<string, string>;

  constructor(code: ErrorCode, message: string, options: AppErrorOptions = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = code;
    this.fieldErrors = options.fieldErrors;
    this.details = options.details;
  }

  static fromPayload(payload: ErrorPayload): AppError {
    return new AppError(payload.code, payload.message, {
      fieldErrors: payload.fieldErrors,
      details: payload.details,
    });
  }

  toPayload(): ErrorPayload {
    return {
      code: this.code,
      message: this.message,
      ...(this.fieldErrors ? { fieldErrors: this.fieldErrors } : {}),
      ...(this.details ? { details: this.details } : {}),
    };
  }
}

export function toErrorPayload(error: unknown): ErrorPayload {
  if (error instanceof AppError) {
    return error.toPayload();
  }
  return {
    code: 'unknown',
    message: 'An unexpected error occurred.',
  };
}
