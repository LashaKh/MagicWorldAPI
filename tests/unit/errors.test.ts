/**
 * Unit Tests for Error Handling Utilities
 *
 * Tests for:
 * - createErrorResponse function
 * - createErrorHandler function
 * - getStatusCodeForError function
 * - normalizeError function
 * - isErrorCode function
 * - getErrorCodes function
 * - getRetryableErrors function
 * - isRetryable function
 * - createContextualError function
 * - ERROR_STATUS_MAP mapping
 * - RetryAfter header for rate limiting
 * - Error message formatting
 *
 * @module tests/unit/errors.test
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  createErrorResponse,
  createErrorHandler,
  getStatusCodeForError,
  normalizeError,
  isErrorCode,
  getErrorCodes,
  getRetryableErrors,
  isRetryable,
  createContextualError,
  ERROR_STATUS_MAP,
} from '@shared/errors';
import type { ErrorCode, ErrorResponse } from '@shared/types';

describe('Error Handling Utilities', () => {
  // ============================================================================
  // Tests for ERROR_STATUS_MAP
  // ============================================================================

  describe('ERROR_STATUS_MAP', () => {
    it('should map all error codes to correct HTTP status codes', () => {
      expect(ERROR_STATUS_MAP.INVALID_PROMPT).toBe(400);
      expect(ERROR_STATUS_MAP.INVALID_PARAMETERS).toBe(400);
      expect(ERROR_STATUS_MAP.PROMPT_TOO_LONG).toBe(400);
      expect(ERROR_STATUS_MAP.UNAUTHORIZED).toBe(401);
      expect(ERROR_STATUS_MAP.CONTENT_POLICY_VIOLATION).toBe(422);
      expect(ERROR_STATUS_MAP.RATE_LIMIT_EXCEEDED).toBe(429);
      expect(ERROR_STATUS_MAP.API_ERROR).toBe(502);
      expect(ERROR_STATUS_MAP.SERVICE_UNAVAILABLE).toBe(503);
      expect(ERROR_STATUS_MAP.TIMEOUT).toBe(504);
      expect(ERROR_STATUS_MAP.INTERNAL_ERROR).toBe(500);
      expect(ERROR_STATUS_MAP.JOB_NOT_FOUND).toBe(404);
      expect(ERROR_STATUS_MAP.STORAGE_ERROR).toBe(500);
    });

    it('should have correct status codes for client errors (4xx)', () => {
      const clientErrorCodes: ErrorCode[] = [
        'INVALID_PROMPT',
        'INVALID_PARAMETERS',
        'PROMPT_TOO_LONG',
        'UNAUTHORIZED',
        'CONTENT_POLICY_VIOLATION',
        'RATE_LIMIT_EXCEEDED',
        'JOB_NOT_FOUND',
      ];

      clientErrorCodes.forEach((code) => {
        const status = ERROR_STATUS_MAP[code];
        expect(status).toBeGreaterThanOrEqual(400);
        expect(status).toBeLessThan(500);
      });
    });

    it('should have correct status codes for server errors (5xx)', () => {
      const serverErrorCodes: ErrorCode[] = [
        'API_ERROR',
        'SERVICE_UNAVAILABLE',
        'TIMEOUT',
        'INTERNAL_ERROR',
        'STORAGE_ERROR',
      ];

      serverErrorCodes.forEach((code) => {
        const status = ERROR_STATUS_MAP[code];
        expect(status).toBeGreaterThanOrEqual(500);
        expect(status).toBeLessThan(600);
      });
    });

    it('should contain all error codes from types', () => {
      const expectedCodes: ErrorCode[] = [
        'INVALID_PROMPT',
        'INVALID_PARAMETERS',
        'PROMPT_TOO_LONG',
        'UNAUTHORIZED',
        'CONTENT_POLICY_VIOLATION',
        'RATE_LIMIT_EXCEEDED',
        'API_ERROR',
        'SERVICE_UNAVAILABLE',
        'TIMEOUT',
        'INTERNAL_ERROR',
        'JOB_NOT_FOUND',
        'STORAGE_ERROR',
      ];

      expectedCodes.forEach((code) => {
        expect(code in ERROR_STATUS_MAP).toBe(true);
      });
    });
  });

  // ============================================================================
  // Tests for createErrorResponse
  // ============================================================================

  describe('createErrorResponse', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2025-11-08T12:00:00Z'));
    });

    it('should create error response with default message', () => {
      const response = createErrorResponse('INVALID_PROMPT');

      expect(response).toMatchObject({
        success: false,
        error: {
          code: 'INVALID_PROMPT',
          message: 'The prompt is invalid or missing',
          timestamp: '2025-11-08T12:00:00.000Z',
          retryable: false,
        },
      });
    });

    it('should create error response with custom message', () => {
      const customMessage = 'Prompt must be at least 10 characters';
      const response = createErrorResponse('INVALID_PROMPT', customMessage);

      expect(response.error.message).toBe(customMessage);
      expect(response.error.code).toBe('INVALID_PROMPT');
    });

    it('should include details when provided', () => {
      const details = { field: 'prompt', value: 'test' };
      const response = createErrorResponse('INVALID_PARAMETERS', undefined, details);

      expect(response.error.details).toEqual(details);
    });

    it('should include retryAfter when provided', () => {
      const response = createErrorResponse(
        'RATE_LIMIT_EXCEEDED',
        undefined,
        undefined,
        60
      );

      expect(response.error.retryAfter).toBe(60);
    });

    it('should set retryable to true for retryable errors', () => {
      const retryableCodes: ErrorCode[] = [
        'RATE_LIMIT_EXCEEDED',
        'SERVICE_UNAVAILABLE',
        'TIMEOUT',
        'API_ERROR',
        'STORAGE_ERROR',
      ];

      retryableCodes.forEach((code) => {
        const response = createErrorResponse(code);
        expect(response.error.retryable).toBe(true);
      });
    });

    it('should set retryable to false for non-retryable errors', () => {
      const nonRetryableCodes: ErrorCode[] = [
        'INVALID_PROMPT',
        'INVALID_PARAMETERS',
        'PROMPT_TOO_LONG',
        'UNAUTHORIZED',
        'CONTENT_POLICY_VIOLATION',
        'JOB_NOT_FOUND',
        'INTERNAL_ERROR',
      ];

      nonRetryableCodes.forEach((code) => {
        const response = createErrorResponse(code);
        expect(response.error.retryable).toBe(false);
      });
    });

    it('should format error response as ErrorResponse type', () => {
      const response = createErrorResponse('JOB_NOT_FOUND');

      expect(response.success).toBe(false);
      expect('error' in response).toBe(true);
      expect(response.error.code).toBeDefined();
      expect(response.error.message).toBeDefined();
      expect(response.error.timestamp).toBeDefined();
    });

    it('should include current timestamp', () => {
      const before = new Date();
      const response = createErrorResponse('INTERNAL_ERROR');
      const after = new Date();

      const timestamp = new Date(response.error.timestamp);
      expect(timestamp.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(timestamp.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('should have default message for each error code', () => {
      const codes: ErrorCode[] = [
        'INVALID_PROMPT',
        'INVALID_PARAMETERS',
        'PROMPT_TOO_LONG',
        'UNAUTHORIZED',
        'CONTENT_POLICY_VIOLATION',
        'RATE_LIMIT_EXCEEDED',
        'API_ERROR',
        'SERVICE_UNAVAILABLE',
        'TIMEOUT',
        'INTERNAL_ERROR',
        'JOB_NOT_FOUND',
        'STORAGE_ERROR',
      ];

      codes.forEach((code) => {
        const response = createErrorResponse(code);
        expect(response.error.message).toBeTruthy();
        expect(typeof response.error.message).toBe('string');
        expect(response.error.message.length).toBeGreaterThan(0);
      });
    });

    it('should prefer custom message over default', () => {
      const customMessage = 'Custom error message';
      const response = createErrorResponse('INVALID_PROMPT', customMessage);

      expect(response.error.message).toBe(customMessage);
      expect(response.error.message).not.toBe('The prompt is invalid or missing');
    });

    it('should support all parameters together', () => {
      const response = createErrorResponse(
        'RATE_LIMIT_EXCEEDED',
        'Too many requests from your IP',
        { requestsAttempted: 101, limit: 100 },
        30
      );

      expect(response).toMatchObject({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests from your IP',
          details: { requestsAttempted: 101, limit: 100 },
          retryAfter: 30,
          retryable: true,
        },
      });
    });
  });

  // ============================================================================
  // Tests for getStatusCodeForError
  // ============================================================================

  describe('getStatusCodeForError', () => {
    it('should return correct status code for valid error codes', () => {
      expect(getStatusCodeForError('INVALID_PROMPT')).toBe(400);
      expect(getStatusCodeForError('RATE_LIMIT_EXCEEDED')).toBe(429);
      expect(getStatusCodeForError('INTERNAL_ERROR')).toBe(500);
      expect(getStatusCodeForError('SERVICE_UNAVAILABLE')).toBe(503);
    });

    it('should return 500 as default for unknown error codes', () => {
      const status = getStatusCodeForError('UNKNOWN_ERROR' as ErrorCode);
      expect(status).toBe(500);
    });

    it('should return numeric status codes', () => {
      const codes: ErrorCode[] = [
        'INVALID_PROMPT',
        'UNAUTHORIZED',
        'JOB_NOT_FOUND',
        'API_ERROR',
        'TIMEOUT',
      ];

      codes.forEach((code) => {
        const status = getStatusCodeForError(code);
        expect(typeof status).toBe('number');
        expect(status).toBeGreaterThanOrEqual(400);
        expect(status).toBeLessThan(600);
      });
    });
  });

  // ============================================================================
  // Tests for createErrorHandler
  // ============================================================================

  describe('createErrorHandler', () => {
    it('should return object with statusCode and body', () => {
      const handler = createErrorHandler('INVALID_PARAMETERS');

      expect(handler).toHaveProperty('statusCode');
      expect(handler).toHaveProperty('body');
      expect(handler).toHaveProperty('headers');
    });

    it('should set correct statusCode from ERROR_STATUS_MAP', () => {
      const handler = createErrorHandler('RATE_LIMIT_EXCEEDED');

      expect(handler.statusCode).toBe(429);
    });

    it('should return JSON body as string', () => {
      const handler = createErrorHandler('INVALID_PROMPT');

      expect(typeof handler.body).toBe('string');
      const parsed = JSON.parse(handler.body);
      expect(parsed.success).toBe(false);
      expect(parsed.error).toBeDefined();
    });

    it('should include Content-Type header', () => {
      const handler = createErrorHandler('INTERNAL_ERROR');

      expect(handler.headers).toBeDefined();
      expect(handler.headers['Content-Type']).toBe('application/json');
    });

    it('should include Retry-After header for rate limiting', () => {
      const handler = createErrorHandler(
        'RATE_LIMIT_EXCEEDED',
        undefined,
        undefined,
        60
      );

      expect(handler.headers).toBeDefined();
      expect(handler.headers['Retry-After']).toBe('60');
    });

    it('should not include Retry-After header when retryAfter is not provided', () => {
      const handler = createErrorHandler('INVALID_PARAMETERS');

      expect(handler.headers).toBeDefined();
      expect(handler.headers['Retry-After']).toBeUndefined();
    });

    it('should include all error response fields in body', () => {
      const handler = createErrorHandler(
        'UNAUTHORIZED',
        'Invalid token',
        { token: 'expired' }
      );

      const parsed = JSON.parse(handler.body) as ErrorResponse;
      expect(parsed.error.code).toBe('UNAUTHORIZED');
      expect(parsed.error.message).toBe('Invalid token');
      expect(parsed.error.details).toEqual({ token: 'expired' });
    });

    it('should handle all error codes', () => {
      const codes: ErrorCode[] = [
        'INVALID_PROMPT',
        'RATE_LIMIT_EXCEEDED',
        'API_ERROR',
        'JOB_NOT_FOUND',
      ];

      codes.forEach((code) => {
        const handler = createErrorHandler(code);
        expect(handler.statusCode).toBe(ERROR_STATUS_MAP[code]);
        expect(handler.body).toBeTruthy();
        const parsed = JSON.parse(handler.body);
        expect(parsed.error.code).toBe(code);
      });
    });
  });

  // ============================================================================
  // Tests for normalizeError
  // ============================================================================

  describe('normalizeError', () => {
    it('should handle Error objects', () => {
      const error = new Error('Something went wrong');
      const response = normalizeError(error);

      expect(response.success).toBe(false);
      expect(response.error.message).toBe('Something went wrong');
      expect(response.error.code).toBe('INTERNAL_ERROR');
    });

    it('should handle string errors', () => {
      const response = normalizeError('API call failed');

      expect(response.success).toBe(false);
      expect(response.error.message).toBe('API call failed');
      expect(response.error.code).toBe('INTERNAL_ERROR');
    });

    it('should handle unknown error types', () => {
      const response = normalizeError({ foo: 'bar' });

      expect(response.success).toBe(false);
      expect(response.error.code).toBe('INTERNAL_ERROR');
      expect(response.error.message).toBe('An unexpected error occurred');
    });

    it('should use custom error code when provided', () => {
      const error = new Error('API timeout');
      const response = normalizeError(error, 'TIMEOUT');

      expect(response.error.code).toBe('TIMEOUT');
      expect(response.error.message).toBe('API timeout');
    });

    it('should default to INTERNAL_ERROR when no code provided', () => {
      const response = normalizeError('Some error');

      expect(response.error.code).toBe('INTERNAL_ERROR');
    });

    it('should preserve error message for Error instances', () => {
      const messages = [
        'Validation failed',
        'Connection timeout',
        'Database error',
      ];

      messages.forEach((msg) => {
        const error = new Error(msg);
        const response = normalizeError(error);
        expect(response.error.message).toBe(msg);
      });
    });
  });

  // ============================================================================
  // Tests for isErrorCode
  // ============================================================================

  describe('isErrorCode', () => {
    it('should return true for valid error codes', () => {
      const validCodes = [
        'INVALID_PROMPT',
        'RATE_LIMIT_EXCEEDED',
        'INTERNAL_ERROR',
        'JOB_NOT_FOUND',
      ];

      validCodes.forEach((code) => {
        expect(isErrorCode(code)).toBe(true);
      });
    });

    it('should return false for invalid error codes', () => {
      expect(isErrorCode('UNKNOWN_ERROR')).toBe(false);
      expect(isErrorCode('invalid_code')).toBe(false);
      expect(isErrorCode('MADE_UP')).toBe(false);
    });

    it('should return false for non-string values', () => {
      expect(isErrorCode(123)).toBe(false);
      expect(isErrorCode(null)).toBe(false);
      expect(isErrorCode(undefined)).toBe(false);
      expect(isErrorCode({ code: 'INVALID_PROMPT' })).toBe(false);
    });

    it('should work as type guard', () => {
      const code: any = 'INVALID_PROMPT';

      if (isErrorCode(code)) {
        // TypeScript should narrow to ErrorCode type
        expect(code in ERROR_STATUS_MAP).toBe(true);
      }
    });
  });

  // ============================================================================
  // Tests for getErrorCodes
  // ============================================================================

  describe('getErrorCodes', () => {
    it('should return array of all error codes', () => {
      const codes = getErrorCodes();

      expect(Array.isArray(codes)).toBe(true);
      expect(codes.length).toBeGreaterThan(0);
    });

    it('should include all expected error codes', () => {
      const codes = getErrorCodes();
      const expectedCodes: ErrorCode[] = [
        'INVALID_PROMPT',
        'INVALID_PARAMETERS',
        'PROMPT_TOO_LONG',
        'UNAUTHORIZED',
        'CONTENT_POLICY_VIOLATION',
        'RATE_LIMIT_EXCEEDED',
        'API_ERROR',
        'SERVICE_UNAVAILABLE',
        'TIMEOUT',
        'INTERNAL_ERROR',
        'JOB_NOT_FOUND',
        'STORAGE_ERROR',
      ];

      expectedCodes.forEach((code) => {
        expect(codes).toContain(code);
      });
    });

    it('should return only valid error codes', () => {
      const codes = getErrorCodes();

      codes.forEach((code) => {
        expect(isErrorCode(code)).toBe(true);
      });
    });

    it('should contain 12 error codes', () => {
      const codes = getErrorCodes();
      expect(codes).toHaveLength(12);
    });
  });

  // ============================================================================
  // Tests for getRetryableErrors
  // ============================================================================

  describe('getRetryableErrors', () => {
    it('should return array of retryable error codes', () => {
      const retryableCodes = getRetryableErrors();

      expect(Array.isArray(retryableCodes)).toBe(true);
      expect(retryableCodes.length).toBeGreaterThan(0);
    });

    it('should include expected retryable errors', () => {
      const retryableCodes = getRetryableErrors();
      const expectedRetryable: ErrorCode[] = [
        'RATE_LIMIT_EXCEEDED',
        'SERVICE_UNAVAILABLE',
        'TIMEOUT',
        'API_ERROR',
        'STORAGE_ERROR',
      ];

      expectedRetryable.forEach((code) => {
        expect(retryableCodes).toContain(code);
      });
    });

    it('should not include non-retryable errors', () => {
      const retryableCodes = getRetryableErrors();
      const nonRetryable: ErrorCode[] = [
        'INVALID_PROMPT',
        'INVALID_PARAMETERS',
        'PROMPT_TOO_LONG',
        'UNAUTHORIZED',
        'CONTENT_POLICY_VIOLATION',
        'JOB_NOT_FOUND',
      ];

      nonRetryable.forEach((code) => {
        expect(retryableCodes).not.toContain(code);
      });
    });

    it('should contain 5 retryable errors', () => {
      const retryableCodes = getRetryableErrors();
      expect(retryableCodes).toHaveLength(5);
    });
  });

  // ============================================================================
  // Tests for isRetryable
  // ============================================================================

  describe('isRetryable', () => {
    it('should return true for retryable errors', () => {
      expect(isRetryable('RATE_LIMIT_EXCEEDED')).toBe(true);
      expect(isRetryable('SERVICE_UNAVAILABLE')).toBe(true);
      expect(isRetryable('TIMEOUT')).toBe(true);
      expect(isRetryable('API_ERROR')).toBe(true);
      expect(isRetryable('STORAGE_ERROR')).toBe(true);
    });

    it('should return false for non-retryable errors', () => {
      expect(isRetryable('INVALID_PROMPT')).toBe(false);
      expect(isRetryable('INVALID_PARAMETERS')).toBe(false);
      expect(isRetryable('PROMPT_TOO_LONG')).toBe(false);
      expect(isRetryable('UNAUTHORIZED')).toBe(false);
      expect(isRetryable('CONTENT_POLICY_VIOLATION')).toBe(false);
      expect(isRetryable('JOB_NOT_FOUND')).toBe(false);
      expect(isRetryable('INTERNAL_ERROR')).toBe(false);
    });
  });

  // ============================================================================
  // Tests for createContextualError
  // ============================================================================

  describe('createContextualError', () => {
    it('should create error response with context', () => {
      const context = { requestId: 'req-123', userId: 'user-456' };
      const response = createContextualError('API_ERROR', 'Gemini API failed', context);

      expect(response.success).toBe(false);
      expect(response.error.code).toBe('API_ERROR');
      expect(response.error.message).toBe('Gemini API failed');
      expect(response.error.details).toBeDefined();
    });

    it('should include context in details', () => {
      const context = { endpoint: '/api/generate-image', duration: 1500 };
      const response = createContextualError(
        'TIMEOUT',
        'Request timed out',
        context
      );

      expect(response.error.details?.context).toEqual(context);
    });

    it('should include timestamp in details', () => {
      const response = createContextualError(
        'SERVICE_UNAVAILABLE',
        'API unavailable'
      );

      expect(response.error.details?.timestamp).toBeDefined();
      expect(typeof response.error.details?.timestamp).toBe('string');
    });

    it('should work without context', () => {
      const response = createContextualError('INTERNAL_ERROR', 'Unknown error');

      expect(response.success).toBe(false);
      expect(response.error.message).toBe('Unknown error');
      expect(response.error.details?.context).toBeUndefined();
    });

    it('should maintain error code and message', () => {
      const context = { details: 'some context' };
      const response = createContextualError('JOB_NOT_FOUND', 'Job 123 not found', context);

      expect(response.error.code).toBe('JOB_NOT_FOUND');
      expect(response.error.message).toBe('Job 123 not found');
    });
  });

  // ============================================================================
  // Integration Tests
  // ============================================================================

  describe('Integration: Error Flow', () => {
    it('should create consistent error responses across functions', () => {
      const code: ErrorCode = 'RATE_LIMIT_EXCEEDED';
      const message = 'Rate limit exceeded';

      const errorResponse = createErrorResponse(code, message, undefined, 30);
      const handler = createErrorHandler(code, message, undefined, 30);

      const parsed = JSON.parse(handler.body) as ErrorResponse;

      expect(parsed.error.code).toBe(errorResponse.error.code);
      expect(parsed.error.message).toBe(errorResponse.error.message);
      expect(parsed.error.retryable).toBe(errorResponse.error.retryable);
      expect(handler.statusCode).toBe(ERROR_STATUS_MAP[code]);
    });

    it('should handle complete error lifecycle', () => {
      // 1. Normalize an error
      const error = new Error('API connection failed');
      const normalized = normalizeError(error, 'API_ERROR');

      // 2. Create handler for response
      const handler = createErrorHandler(
        normalized.error.code,
        normalized.error.message,
        { originalError: error.message },
        10
      );

      // 3. Verify handler is valid for HTTP response
      expect(handler.statusCode).toBe(502); // API_ERROR = 502
      expect(handler.headers['Content-Type']).toBe('application/json');
      expect(handler.headers['Retry-After']).toBe('10');

      // 4. Parse and verify response structure
      const parsed = JSON.parse(handler.body) as ErrorResponse;
      expect(parsed.success).toBe(false);
      expect(parsed.error.retryable).toBe(true);
    });

    it('should support all error codes in complete workflow', () => {
      const codes = getErrorCodes();

      codes.forEach((code) => {
        // Verify code is valid
        expect(isErrorCode(code)).toBe(true);

        // Create response
        const response = createErrorResponse(code);
        expect(response.error.code).toBe(code);

        // Create handler
        const handler = createErrorHandler(code);
        expect(handler.statusCode).toBe(ERROR_STATUS_MAP[code]);

        // Parse body
        const parsed = JSON.parse(handler.body) as ErrorResponse;
        expect(parsed.error.code).toBe(code);

        // Check retryability
        const retryable = isRetryable(code);
        expect(retryable).toBe(
          getRetryableErrors().includes(code)
        );
      });
    });
  });
});
