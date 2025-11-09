/**
 * Unit Tests for Common Utilities
 *
 * Tests utilities used across all API endpoints:
 * - Job ID generation and validation (UUID v4)
 * - CORS headers and configuration
 * - Response helper functions
 * - Timestamp utilities
 * - Type guards and validators
 * - Request utilities and parsing
 *
 * @see netlify/functions/shared/utils.ts
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  // Job ID utilities
  generateJobId,
  isValidJobId,
  // Timestamp utilities
  getCurrentTimestamp,
  getTimestampInSeconds,
  formatDuration,
  // Response helpers
  successImageResponse,
  successJobCreatedResponse,
  successJobStatusResponse,
  successHealthCheckResponse,
  errorResponse,
  // Response formatting
  formatResponse,
  formatSuccessResponse,
  formatErrorResponse,
  getStatusCode,
  // Constants
  CORS_HEADERS,
  CORS_PREFLIGHT_HEADERS,
  JSON_CONTENT_TYPE,
  RESPONSE_HEADERS,
  ERROR_STATUS_MAP,
  // Request utilities
  safeJsonParse,
  extractJobId,
  // Type guards
  isObject,
  getString,
  getNumber,
  getBoolean,
} from '@shared/utils';

// ============================================================================
// Job ID Generation Tests
// ============================================================================

describe('Job ID Generation', () => {
  describe('generateJobId', () => {
    it('should generate a UUID v4 string', () => {
      const jobId = generateJobId();

      expect(typeof jobId).toBe('string');
      expect(jobId).toHaveLength(36); // UUID v4 format: 8-4-4-4-12 = 36 characters
    });

    it('should generate unique job IDs', () => {
      const jobId1 = generateJobId();
      const jobId2 = generateJobId();
      const jobId3 = generateJobId();

      expect(jobId1).not.toBe(jobId2);
      expect(jobId2).not.toBe(jobId3);
      expect(jobId1).not.toBe(jobId3);
    });

    it('should follow UUID v4 format pattern', () => {
      const jobId = generateJobId();
      const uuidv4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

      expect(uuidv4Pattern.test(jobId)).toBe(true);
    });

    it('should have correct structure with hyphens', () => {
      const jobId = generateJobId();
      const parts = jobId.split('-');

      expect(parts).toHaveLength(5);
      expect(parts[0]).toHaveLength(8);
      expect(parts[1]).toHaveLength(4);
      expect(parts[2]).toHaveLength(4);
      expect(parts[3]).toHaveLength(4);
      expect(parts[4]).toHaveLength(12);
    });

    it('should have version 4 in third segment', () => {
      const jobId = generateJobId();
      const versionDigit = jobId.charAt(14); // Position of version digit

      expect(versionDigit).toBe('4');
    });

    it('should have valid variant in fourth segment', () => {
      const jobId = generateJobId();
      const variantDigit = jobId.charAt(19); // Position of variant digit

      expect(['8', '9', 'a', 'b', 'A', 'B']).toContain(variantDigit.toLowerCase());
    });
  });

  describe('isValidJobId', () => {
    it('should validate a properly formatted UUID v4', () => {
      const jobId = generateJobId();

      expect(isValidJobId(jobId)).toBe(true);
    });

    it('should validate multiple generated UUIDs', () => {
      const jobIds = Array.from({ length: 10 }, () => generateJobId());

      jobIds.forEach((jobId) => {
        expect(isValidJobId(jobId)).toBe(true);
      });
    });

    it('should accept a valid UUID v4 string', () => {
      const validUuid = '550e8400-e29b-41d4-a716-446655440000';

      expect(isValidJobId(validUuid)).toBe(true);
    });

    it('should reject invalid job IDs', () => {
      const invalidIds = [
        'invalid-id',
        '550e8400-e29b-11d4-a716-446655440000', // v1 not v4
        '550e8400-e29b-21d4-a716-446655440000', // v2 not v4
        '550e8400-e29b-41d4-0716-446655440000', // Invalid variant
        '550e8400-e29b-41d4-c716-446655440000', // Invalid variant (c)
        'not-a-uuid',
        '',
        '550e8400-e29b-41d4-a716', // Too short
        'g50e8400-e29b-41d4-a716-446655440000', // Invalid hex character
      ];

      invalidIds.forEach((id) => {
        expect(isValidJobId(id)).toBe(false);
      });
    });

    it('should reject null or undefined', () => {
      // @ts-ignore
      expect(isValidJobId(null)).toBe(false);
      // @ts-ignore
      expect(isValidJobId(undefined)).toBe(false);
    });

    it('should be case-insensitive', () => {
      const uppercaseId = 'A50E8400-E29B-41D4-A716-446655440000';
      const lowercaseId = 'a50e8400-e29b-41d4-a716-446655440000';
      const mixedId = 'a50E8400-e29B-41d4-A716-446655440000';

      expect(isValidJobId(uppercaseId)).toBe(true);
      expect(isValidJobId(lowercaseId)).toBe(true);
      expect(isValidJobId(mixedId)).toBe(true);
    });

    it('should validate real-world UUID examples', () => {
      const realWorldUuids = [
        '123e4567-e89b-41d4-a716-446655440000',
        '550e8400-e29b-41d4-a716-446655440000',
        '6ba7b810-9dad-41d4-80f4-52c56efc47ff',
      ];

      realWorldUuids.forEach((uuid) => {
        expect(isValidJobId(uuid)).toBe(true);
      });
    });
  });
});

// ============================================================================
// Timestamp Utilities Tests
// ============================================================================

describe('Timestamp Utilities', () => {
  describe('getCurrentTimestamp', () => {
    it('should return an ISO 8601 formatted timestamp', () => {
      const timestamp = getCurrentTimestamp();
      const iso8601Pattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

      expect(iso8601Pattern.test(timestamp)).toBe(true);
    });

    it('should end with Z timezone indicator', () => {
      const timestamp = getCurrentTimestamp();

      expect(timestamp).toMatch(/Z$/);
    });

    it('should return a valid ISO timestamp that can be parsed', () => {
      const timestamp = getCurrentTimestamp();
      const date = new Date(timestamp);

      expect(date instanceof Date).toBe(true);
      expect(date.toString()).not.toBe('Invalid Date');
    });

    it('should return timestamps very close to current time', () => {
      const beforeTime = Date.now();
      const timestamp = getCurrentTimestamp();
      const afterTime = Date.now();

      const parsedTime = new Date(timestamp).getTime();

      expect(parsedTime).toBeGreaterThanOrEqual(beforeTime);
      expect(parsedTime).toBeLessThanOrEqual(afterTime);
    });

    it('should include milliseconds', () => {
      const timestamp = getCurrentTimestamp();
      const parts = timestamp.split('.');

      expect(parts).toHaveLength(2);
      expect(parts[1]).toMatch(/^\d{3}Z$/); // Should be 3 digits followed by Z
    });
  });

  describe('getTimestampInSeconds', () => {
    it('should return a timestamp in the future', () => {
      const now = new Date();
      const future = new Date(getTimestampInSeconds(60));

      expect(future.getTime()).toBeGreaterThan(now.getTime());
    });

    it('should return a timestamp approximately N seconds in the future', () => {
      const beforeTime = Date.now();
      const futureTimestamp = getTimestampInSeconds(60);
      const futureTime = new Date(futureTimestamp).getTime();
      const afterTime = Date.now();

      const expectedTime = beforeTime + 60 * 1000;
      const difference = Math.abs(futureTime - expectedTime);

      // Allow 100ms tolerance for test execution time
      expect(difference).toBeLessThan(100);
    });

    it('should handle zero seconds', () => {
      const beforeTime = Date.now();
      const timestamp = getTimestampInSeconds(0);
      const afterTime = Date.now();

      const parsedTime = new Date(timestamp).getTime();

      expect(parsedTime).toBeGreaterThanOrEqual(beforeTime);
      expect(parsedTime).toBeLessThanOrEqual(afterTime);
    });

    it('should handle large time values', () => {
      const largeSeconds = 3600; // 1 hour
      const beforeTime = Date.now();
      const timestamp = getTimestampInSeconds(largeSeconds);
      const futureTime = new Date(timestamp).getTime();
      const afterTime = Date.now();

      const expectedTime = beforeTime + largeSeconds * 1000;
      const difference = Math.abs(futureTime - expectedTime);

      expect(difference).toBeLessThan(200);
    });

    it('should return ISO 8601 formatted timestamps', () => {
      const timestamp = getTimestampInSeconds(30);
      const iso8601Pattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

      expect(iso8601Pattern.test(timestamp)).toBe(true);
    });
  });

  describe('formatDuration', () => {
    it('should format milliseconds to seconds', () => {
      expect(formatDuration(1000)).toBe('1 second');
      expect(formatDuration(30000)).toBe('30 seconds');
      expect(formatDuration(5000)).toBe('5 seconds');
    });

    it('should format milliseconds to minutes', () => {
      expect(formatDuration(60000)).toBe('1 minute');
      expect(formatDuration(120000)).toBe('2 minutes');
      expect(formatDuration(180000)).toBe('3 minutes');
    });

    it('should format milliseconds to minutes and seconds', () => {
      expect(formatDuration(90000)).toBe('1 minute 30 seconds');
      expect(formatDuration(150000)).toBe('2 minutes 30 seconds');
      expect(formatDuration(61000)).toBe('1 minute 1 second');
    });

    it('should use singular "second" when appropriate', () => {
      expect(formatDuration(1000)).toContain('1 second');
      expect(formatDuration(61000)).toContain('1 second');
    });

    it('should use plural "seconds" when appropriate', () => {
      expect(formatDuration(2000)).toContain('2 seconds');
      expect(formatDuration(120000)).not.toContain('0 seconds');
    });

    it('should use singular "minute" when appropriate', () => {
      expect(formatDuration(60000)).toContain('1 minute');
      expect(formatDuration(90000)).toContain('1 minute');
    });

    it('should use plural "minutes" when appropriate', () => {
      expect(formatDuration(120000)).toContain('2 minutes');
      expect(formatDuration(180000)).toContain('3 minutes');
    });

    it('should handle zero milliseconds', () => {
      expect(formatDuration(0)).toBe('0 seconds');
    });

    it('should round milliseconds to nearest second', () => {
      expect(formatDuration(500)).toBe('1 second'); // Rounds to 1
      expect(formatDuration(400)).toBe('0 seconds'); // Rounds to 0
      expect(formatDuration(1500)).toBe('2 seconds'); // Rounds to 2
    });

    it('should handle large durations', () => {
      const result = formatDuration(3661000); // 61 minutes 1 second
      expect(result).toContain('minute');
      expect(result).toContain('second');
    });
  });
});

// ============================================================================
// CORS Headers Tests
// ============================================================================

describe('CORS Headers', () => {
  it('should define CORS_HEADERS constant', () => {
    expect(CORS_HEADERS).toBeDefined();
    expect(typeof CORS_HEADERS).toBe('object');
  });

  it('should have Access-Control-Allow-Origin in CORS_HEADERS', () => {
    expect(CORS_HEADERS['Access-Control-Allow-Origin']).toBe('*');
  });

  it('should have correct allowed methods', () => {
    expect(CORS_HEADERS['Access-Control-Allow-Methods']).toContain('GET');
    expect(CORS_HEADERS['Access-Control-Allow-Methods']).toContain('POST');
    expect(CORS_HEADERS['Access-Control-Allow-Methods']).toContain('OPTIONS');
  });

  it('should have Content-Type in CORS_HEADERS', () => {
    expect(CORS_HEADERS['Content-Type']).toBe('application/json');
  });

  it('should define CORS_PREFLIGHT_HEADERS constant', () => {
    expect(CORS_PREFLIGHT_HEADERS).toBeDefined();
    expect(typeof CORS_PREFLIGHT_HEADERS).toBe('object');
  });

  it('should have JSON_CONTENT_TYPE constant', () => {
    expect(JSON_CONTENT_TYPE).toBe('application/json');
  });

  it('should have RESPONSE_HEADERS constant', () => {
    expect(RESPONSE_HEADERS).toBeDefined();
    expect(RESPONSE_HEADERS['Content-Type']).toBe('application/json');
  });
});

// ============================================================================
// Response Helper Functions Tests
// ============================================================================

describe('Response Helpers', () => {
  describe('successImageResponse', () => {
    it('should create a valid image response', () => {
      const base64Image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA';
      const mimeType = 'image/png';

      const response = successImageResponse(base64Image, mimeType);

      expect(response.success).toBe(true);
      expect(response.image).toBe(base64Image);
      expect(response.mimeType).toBe(mimeType);
    });

    it('should include generatedAt timestamp', () => {
      const response = successImageResponse('data:image/png;base64,test', 'image/png');

      expect(response.generatedAt).toBeDefined();
      expect(typeof response.generatedAt).toBe('string');
      expect(new Date(response.generatedAt)).not.toBeNull();
    });

    it('should support different MIME types', () => {
      const mimeTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

      mimeTypes.forEach((mimeType) => {
        const response = successImageResponse('data:' + mimeType + ';base64,test', mimeType);
        expect(response.mimeType).toBe(mimeType);
      });
    });
  });

  describe('successJobCreatedResponse', () => {
    it('should create a valid job created response', () => {
      const jobId = generateJobId();
      const statusUrlPath = '/api/generate-music/status';
      const estimatedSeconds = 60;

      const response = successJobCreatedResponse(jobId, statusUrlPath, estimatedSeconds);

      expect(response.success).toBe(true);
      expect(response.jobId).toBe(jobId);
      expect(response.statusUrl).toContain(jobId);
      expect(response.statusUrl).toContain(statusUrlPath);
    });

    it('should include formatted estimated time', () => {
      const response = successJobCreatedResponse(generateJobId(), '/api/path', 60);

      expect(response.estimatedTime).toBeDefined();
      expect(response.estimatedTime).toContain('minute');
    });

    it('should handle different estimated times', () => {
      const response30s = successJobCreatedResponse(generateJobId(), '/api/path', 30);
      const response300s = successJobCreatedResponse(generateJobId(), '/api/path', 300);

      expect(response30s.estimatedTime).toContain('30 seconds');
      expect(response300s.estimatedTime).toContain('5 minutes');
    });

    it('should construct correct status URL', () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';
      const statusUrlPath = '/api/generate-music/status';

      const response = successJobCreatedResponse(jobId, statusUrlPath, 60);

      expect(response.statusUrl).toBe(`${statusUrlPath}/${jobId}`);
    });
  });

  describe('successJobStatusResponse', () => {
    it('should create a valid job status response', () => {
      const jobId = generateJobId();

      const response = successJobStatusResponse(jobId, 'processing', 50);

      expect(response.jobId).toBe(jobId);
      expect(response.status).toBe('processing');
      expect(response.progress).toBe(50);
    });

    it('should support all valid status values', () => {
      const jobId = generateJobId();
      const statuses = ['pending', 'processing', 'completed', 'failed'] as const;

      statuses.forEach((status) => {
        const response = successJobStatusResponse(jobId, status, 25);
        expect(response.status).toBe(status);
      });
    });

    it('should clamp progress between 0 and 100', () => {
      const jobId = generateJobId();

      const negativeDamped = successJobStatusResponse(jobId, 'processing', -50);
      const over100Damped = successJobStatusResponse(jobId, 'processing', 150);

      expect(negativeDamped.progress).toBe(0);
      expect(over100Damped.progress).toBe(100);
    });

    it('should include optional message when provided', () => {
      const jobId = generateJobId();
      const message = 'Generating music...';

      const response = successJobStatusResponse(jobId, 'processing', 50, message);

      expect(response.message).toBe(message);
    });

    it('should include optional result when provided', () => {
      const jobId = generateJobId();
      const result = { url: 'https://example.com/music.mp3' };

      const response = successJobStatusResponse(jobId, 'completed', 100, undefined, result);

      expect(response.result).toEqual(result);
    });

    it('should include optional error when provided', () => {
      const jobId = generateJobId();
      const error = { code: 'API_ERROR', message: 'Failed to generate' };

      const response = successJobStatusResponse(jobId, 'failed', 0, undefined, undefined, error);

      expect(response.error).toEqual(error);
    });

    it('should not include undefined optional fields', () => {
      const response = successJobStatusResponse(generateJobId(), 'pending', 0);

      expect('message' in response && response.message !== undefined).toBe(false);
      expect('result' in response && response.result !== undefined).toBe(false);
      expect('error' in response && response.error !== undefined).toBe(false);
    });
  });

  describe('successHealthCheckResponse', () => {
    it('should create a valid health check response', () => {
      const response = successHealthCheckResponse('healthy', {
        gemini: { status: 'ok' },
      });

      expect(response.status).toBe('healthy');
      expect(response.services).toBeDefined();
    });

    it('should support all health status values', () => {
      const statuses = ['healthy', 'degraded', 'unhealthy'] as const;

      statuses.forEach((status) => {
        const response = successHealthCheckResponse(status, {});
        expect(response.status).toBe(status);
      });
    });

    it('should include service status information', () => {
      const services = {
        gemini: { status: 'ok', latency: 150 },
        aiMusic: { status: 'ok', latency: 200 },
        falAi: { status: 'error', latency: null },
      };

      const response = successHealthCheckResponse('degraded', services);

      expect(response.services).toEqual(services);
    });

    it('should include timestamp', () => {
      const response = successHealthCheckResponse('healthy', {});

      expect(response.timestamp).toBeDefined();
      expect(typeof response.timestamp).toBe('string');
      expect(new Date(response.timestamp)).not.toBeNull();
    });
  });

  describe('errorResponse', () => {
    it('should create a valid error response', () => {
      const response = errorResponse('INVALID_PROMPT', 'Prompt must not be empty');

      expect(response.success).toBe(false);
      expect(response.error.code).toBe('INVALID_PROMPT');
      expect(response.error.message).toBe('Prompt must not be empty');
    });

    it('should include error code', () => {
      const errorCodes = [
        'INVALID_PROMPT',
        'INVALID_PARAMETERS',
        'UNAUTHORIZED',
        'API_ERROR',
        'INTERNAL_ERROR',
      ] as const;

      errorCodes.forEach((code) => {
        const response = errorResponse(code, 'Error message');
        expect(response.error.code).toBe(code);
      });
    });

    it('should include timestamp', () => {
      const response = errorResponse('API_ERROR', 'Something went wrong');

      expect(response.error.timestamp).toBeDefined();
      expect(new Date(response.error.timestamp)).not.toBeNull();
    });

    it('should include optional details', () => {
      const details = { providedLength: 0 };
      const response = errorResponse('INVALID_PROMPT', 'Message', details);

      expect(response.error.details).toEqual(details);
    });

    it('should default retryable to false', () => {
      const response = errorResponse('INTERNAL_ERROR', 'Server error');

      expect(response.error.retryable).toBe(false);
    });

    it('should set retryable when specified', () => {
      const response = errorResponse('RATE_LIMIT_EXCEEDED', 'Too many requests', undefined, true);

      expect(response.error.retryable).toBe(true);
    });

    it('should include retryAfter when specified', () => {
      const response = errorResponse('RATE_LIMIT_EXCEEDED', 'Too many requests', undefined, true, 60);

      expect(response.error.retryAfter).toBe(60);
    });
  });
});

// ============================================================================
// Response Formatting Tests
// ============================================================================

describe('Response Formatting', () => {
  describe('getStatusCode', () => {
    it('should return correct HTTP status codes for error codes', () => {
      expect(getStatusCode('INVALID_PROMPT')).toBe(400);
      expect(getStatusCode('INVALID_PARAMETERS')).toBe(400);
      expect(getStatusCode('UNAUTHORIZED')).toBe(401);
      expect(getStatusCode('CONTENT_POLICY_VIOLATION')).toBe(422);
      expect(getStatusCode('RATE_LIMIT_EXCEEDED')).toBe(429);
      expect(getStatusCode('JOB_NOT_FOUND')).toBe(404);
      expect(getStatusCode('API_ERROR')).toBe(502);
      expect(getStatusCode('SERVICE_UNAVAILABLE')).toBe(503);
      expect(getStatusCode('TIMEOUT')).toBe(504);
      expect(getStatusCode('INTERNAL_ERROR')).toBe(500);
    });

    it('should default to 500 for unknown error codes', () => {
      // @ts-ignore
      expect(getStatusCode('UNKNOWN_ERROR')).toBe(500);
    });
  });

  describe('formatResponse', () => {
    it('should format a response with correct structure', () => {
      const body = { success: true, data: 'test' };

      const response = formatResponse(200, body);

      expect(response.statusCode).toBe(200);
      expect(response.headers).toBeDefined();
      expect(typeof response.body).toBe('string');
    });

    it('should include CORS headers', () => {
      const response = formatResponse(200, {});

      expect(response.headers['Access-Control-Allow-Origin']).toBeDefined();
      expect(response.headers['Content-Type']).toBe('application/json');
    });

    it('should JSON stringify the body', () => {
      const body = { key: 'value', nested: { prop: 123 } };

      const response = formatResponse(200, body);

      expect(JSON.parse(response.body)).toEqual(body);
    });

    it('should merge custom headers with CORS headers', () => {
      const customHeaders = { 'X-Custom-Header': 'custom-value' };

      const response = formatResponse(200, {}, customHeaders);

      expect(response.headers['X-Custom-Header']).toBe('custom-value');
      expect(response.headers['Access-Control-Allow-Origin']).toBeDefined();
    });

    it('should handle different status codes', () => {
      expect(formatResponse(200, {}).statusCode).toBe(200);
      expect(formatResponse(400, {}).statusCode).toBe(400);
      expect(formatResponse(500, {}).statusCode).toBe(500);
    });
  });

  describe('formatSuccessResponse', () => {
    it('should format response with 200 status code', () => {
      const response = formatSuccessResponse({ data: 'success' });

      expect(response.statusCode).toBe(200);
    });

    it('should include CORS headers', () => {
      const response = formatSuccessResponse({});

      expect(response.headers['Access-Control-Allow-Origin']).toBeDefined();
    });

    it('should merge custom headers', () => {
      const response = formatSuccessResponse({}, { 'X-Custom': 'value' });

      expect(response.headers['X-Custom']).toBe('value');
    });
  });

  describe('formatErrorResponse', () => {
    it('should use error code to determine status code', () => {
      const errorBody = errorResponse('INVALID_PROMPT', 'Invalid');

      const response = formatErrorResponse('INVALID_PROMPT', errorBody);

      expect(response.statusCode).toBe(400);
    });

    it('should format as error response', () => {
      const errorBody = errorResponse('API_ERROR', 'Server error');

      const response = formatErrorResponse('API_ERROR', errorBody);

      expect(response.statusCode).toBe(502);
      expect(JSON.parse(response.body).success).toBe(false);
    });

    it('should include CORS headers', () => {
      const errorBody = errorResponse('INTERNAL_ERROR', 'Error');

      const response = formatErrorResponse('INTERNAL_ERROR', errorBody);

      expect(response.headers['Access-Control-Allow-Origin']).toBeDefined();
    });
  });
});

// ============================================================================
// Type Guards and Validators Tests
// ============================================================================

describe('Type Guards and Validators', () => {
  describe('isObject', () => {
    it('should return true for plain objects', () => {
      expect(isObject({})).toBe(true);
      expect(isObject({ key: 'value' })).toBe(true);
      expect(isObject({ nested: { prop: 123 } })).toBe(true);
    });

    it('should return false for null', () => {
      expect(isObject(null)).toBe(false);
    });

    it('should return false for arrays', () => {
      expect(isObject([])).toBe(false);
      expect(isObject([1, 2, 3])).toBe(false);
    });

    it('should return false for primitives', () => {
      expect(isObject('string')).toBe(false);
      expect(isObject(123)).toBe(false);
      expect(isObject(true)).toBe(false);
      expect(isObject(undefined)).toBe(false);
    });

    it('should return true for class instances that are objects', () => {
      const date = new Date();
      expect(isObject(date)).toBe(true);
    });
  });

  describe('getString', () => {
    it('should return string value from object', () => {
      const obj = { prompt: 'test prompt' };

      expect(getString(obj, 'prompt')).toBe('test prompt');
    });

    it('should trim whitespace by default', () => {
      const obj = { prompt: '  test prompt  ' };

      expect(getString(obj, 'prompt')).toBe('test prompt');
    });

    it('should not trim when trim is false', () => {
      const obj = { prompt: '  test prompt  ' };

      expect(getString(obj, 'prompt', false)).toBe('  test prompt  ');
    });

    it('should return undefined for missing key', () => {
      const obj = { other: 'value' };

      expect(getString(obj, 'prompt')).toBeUndefined();
    });

    it('should return undefined for non-string values', () => {
      const obj = { value: 123, flag: true, data: null };

      expect(getString(obj, 'value')).toBeUndefined();
      expect(getString(obj, 'flag')).toBeUndefined();
      expect(getString(obj, 'data')).toBeUndefined();
    });

    it('should handle empty strings', () => {
      const obj = { prompt: '' };

      expect(getString(obj, 'prompt')).toBe('');
    });

    it('should handle strings with only whitespace', () => {
      const obj = { prompt: '   ' };

      expect(getString(obj, 'prompt')).toBe('');
    });
  });

  describe('getNumber', () => {
    it('should return number value from object', () => {
      const obj = { duration: 60, temperature: 0.7 };

      expect(getNumber(obj, 'duration')).toBe(60);
      expect(getNumber(obj, 'temperature')).toBe(0.7);
    });

    it('should handle zero', () => {
      const obj = { count: 0 };

      expect(getNumber(obj, 'count')).toBe(0);
    });

    it('should handle negative numbers', () => {
      const obj = { offset: -10 };

      expect(getNumber(obj, 'offset')).toBe(-10);
    });

    it('should return undefined for missing key', () => {
      const obj = { other: 'value' };

      expect(getNumber(obj, 'duration')).toBeUndefined();
    });

    it('should return undefined for non-number values', () => {
      const obj = { duration: '60', flag: true, data: null };

      expect(getNumber(obj, 'duration')).toBeUndefined();
      expect(getNumber(obj, 'flag')).toBeUndefined();
      expect(getNumber(obj, 'data')).toBeUndefined();
    });
  });

  describe('getBoolean', () => {
    it('should return boolean value from object', () => {
      const obj = { instrumental: true, extended: false };

      expect(getBoolean(obj, 'instrumental')).toBe(true);
      expect(getBoolean(obj, 'extended')).toBe(false);
    });

    it('should return undefined for missing key', () => {
      const obj = { other: 'value' };

      expect(getBoolean(obj, 'instrumental')).toBeUndefined();
    });

    it('should return undefined for non-boolean values', () => {
      const obj = { flag: 1, value: 'true', data: null };

      expect(getBoolean(obj, 'flag')).toBeUndefined();
      expect(getBoolean(obj, 'value')).toBeUndefined();
      expect(getBoolean(obj, 'data')).toBeUndefined();
    });
  });
});

// ============================================================================
// Request Utilities Tests
// ============================================================================

describe('Request Utilities', () => {
  describe('safeJsonParse', () => {
    it('should parse valid JSON', () => {
      const json = '{"prompt": "a cat", "style": "realistic"}';

      const result = safeJsonParse(json);

      expect(result).toEqual({ prompt: 'a cat', style: 'realistic' });
    });

    it('should return null on invalid JSON', () => {
      const invalidJson = 'invalid json';

      expect(safeJsonParse(invalidJson)).toBeNull();
    });

    it('should handle JSON with various types', () => {
      const json = '{"text": "value", "number": 42, "boolean": true, "null": null}';

      const result = safeJsonParse(json);

      expect(result?.text).toBe('value');
      expect(result?.number).toBe(42);
      expect(result?.boolean).toBe(true);
      expect(result?.null).toBeNull();
    });

    it('should handle nested objects', () => {
      const json = '{"nested": {"key": "value"}}';

      const result = safeJsonParse(json);

      expect(result?.nested.key).toBe('value');
    });

    it('should handle arrays', () => {
      const json = '{"items": [1, 2, 3]}';

      const result = safeJsonParse(json);

      expect(Array.isArray(result?.items)).toBe(true);
      expect(result?.items).toEqual([1, 2, 3]);
    });

    it('should return null for empty string', () => {
      expect(safeJsonParse('')).toBeNull();
    });

    it('should return null for malformed JSON', () => {
      const malformed = '{"key": "value"'; // Missing closing brace

      expect(safeJsonParse(malformed)).toBeNull();
    });

    it('should handle JSON with trailing/leading whitespace', () => {
      const json = '  {"key": "value"}  ';

      const result = safeJsonParse(json);

      expect(result?.key).toBe('value');
    });
  });

  describe('extractJobId', () => {
    it('should extract valid job ID from path', () => {
      const jobId = generateJobId();
      const path = `/api/generate-music/status/${jobId}`;

      const extracted = extractJobId(path, '/api/generate-music/status');

      expect(extracted).toBe(jobId);
    });

    it('should return null for invalid job ID format', () => {
      const path = '/api/generate-music/status/invalid-id';

      const extracted = extractJobId(path, '/api/generate-music/status');

      expect(extracted).toBeNull();
    });

    it('should return null for missing job ID', () => {
      const path = '/api/generate-music/status';

      const extracted = extractJobId(path, '/api/generate-music/status');

      expect(extracted).toBeNull();
    });

    it('should return null for mismatched path', () => {
      const jobId = generateJobId();
      const path = `/api/other/path/${jobId}`;

      const extracted = extractJobId(path, '/api/generate-music/status');

      expect(extracted).toBeNull();
    });

    it('should handle different path patterns', () => {
      const jobId = generateJobId();

      const music = extractJobId(
        `/api/generate-music/status/${jobId}`,
        '/api/generate-music/status'
      );

      const video = extractJobId(
        `/api/generate-video/status/${jobId}`,
        '/api/generate-video/status'
      );

      expect(music).toBe(jobId);
      expect(video).toBe(jobId);
    });

    it('should validate UUID format of extracted ID', () => {
      const invalidUuid = 'not-a-valid-uuid';
      const path = `/api/generate-music/status/${invalidUuid}`;

      const extracted = extractJobId(path, '/api/generate-music/status');

      expect(extracted).toBeNull();
    });

    it('should handle lowercase UUID', () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';
      const path = `/api/generate-music/status/${jobId}`;

      const extracted = extractJobId(path, '/api/generate-music/status');

      expect(extracted).toBe(jobId);
    });

    it('should validate UUID format strictly (case-sensitive pattern match)', () => {
      // extractJobId validates the UUID format strictly - lowercase UUIDs work
      const lowercaseJobId = 'a50e8400-e29b-41d4-a716-446655440000';
      const path = `/api/generate-music/status/${lowercaseJobId}`;

      const extracted = extractJobId(path, '/api/generate-music/status');

      expect(extracted).toBe(lowercaseJobId);
    });
  });
});

// ============================================================================
// Integration Tests
// ============================================================================

describe('Integration Tests', () => {
  it('should generate job ID and validate it', () => {
    const jobId = generateJobId();
    const isValid = isValidJobId(jobId);

    expect(isValid).toBe(true);
  });

  it('should format complete job response', () => {
    const jobId = generateJobId();
    const statusUrl = '/api/generate-music/status';

    const response = successJobCreatedResponse(jobId, statusUrl, 60);

    expect(response.jobId).toBe(jobId);
    expect(isValidJobId(response.jobId)).toBe(true);
    expect(response.statusUrl).toContain(jobId);
  });

  it('should extract and validate job ID from status URL', () => {
    const jobId = generateJobId();
    const path = `/api/generate-music/status/${jobId}`;

    const extracted = extractJobId(path, '/api/generate-music/status');

    expect(extracted).toBe(jobId);
    expect(isValidJobId(extracted!)).toBe(true);
  });

  it('should format error response with correct status code', () => {
    const errorBody = errorResponse('INVALID_PROMPT', 'Prompt is required');
    const response = formatErrorResponse('INVALID_PROMPT', errorBody);

    expect(response.statusCode).toBe(400);
    expect(response.headers['Access-Control-Allow-Origin']).toBeDefined();
    expect(JSON.parse(response.body).success).toBe(false);
  });

  it('should handle complete request-response cycle', () => {
    const requestBody = '{"prompt": "a beautiful sunset"}';
    const parsed = safeJsonParse(requestBody);

    expect(parsed).not.toBeNull();

    const prompt = getString(parsed!, 'prompt');
    expect(prompt).toBe('a beautiful sunset');

    const successResp = successImageResponse('data:image/png;base64,test', 'image/png');
    const formatted = formatSuccessResponse(successResp);

    expect(formatted.statusCode).toBe(200);
    expect(formatted.headers['Content-Type']).toBe('application/json');
  });
});
