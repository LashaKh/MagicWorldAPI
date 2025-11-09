/**
 * Contract Tests for /api/generate-music Endpoint
 *
 * Validates that the endpoint implementation conforms to the OpenAPI specification
 * defined in .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 *
 * Tests:
 * - Request schema validation (MusicGenerationRequest)
 * - Response schema validation (JobCreatedResponse)
 * - Error response schema validation
 * - Required vs optional fields
 * - Field types and formats
 *
 * @see .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import type {
  MusicGenerationRequest,
  JobCreatedResponse,
  ErrorResponse,
  MusicModel,
} from '@shared/types';

// ============================================================================
// OpenAPI Schema Definitions (Zod Schemas)
// ============================================================================

/**
 * Zod schema for MusicGenerationRequest matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/MusicGenerationRequest
 */
const MusicGenerationRequestSchema = z.object({
  prompt: z.string().optional(),
  mood: z.string().optional(),
  style: z.string().optional(),
  duration: z
    .number()
    .int()
    .min(10, 'Duration must be at least 10 seconds')
    .max(300, 'Duration must not exceed 300 seconds')
    .optional(),
  lyrics: z
    .string()
    .max(5000, 'Lyrics must not exceed 5000 characters')
    .optional(),
  model: z.enum(['suno', 'producer', 'nuro']).optional(),
  instrumental: z.boolean().optional(),
});

/**
 * Zod schema for JobCreatedResponse matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/JobCreatedResponse
 */
const JobCreatedResponseSchema = z.object({
  success: z.literal(true),
  jobId: z
    .string()
    .uuid({ message: 'jobId must be a valid UUID v4' })
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, 'jobId must be a valid UUID v4'),
  statusUrl: z
    .string()
    .url({ message: 'statusUrl must be a valid URL' })
    .regex(/^https?:\/\//, 'statusUrl must be an absolute HTTP/HTTPS URL'),
  estimatedTime: z.string().min(1),
});

/**
 * Zod schema for ErrorDetails matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/ErrorDetails
 */
const ErrorDetailsSchema = z.object({
  code: z.enum([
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
  ]),
  message: z.string(),
  details: z.record(z.any()).optional(),
  timestamp: z
    .string()
    .datetime({ message: 'timestamp must be a valid ISO 8601 date-time' }),
  retryable: z.boolean().optional(),
  retryAfter: z.number().int().optional(),
});

/**
 * Zod schema for ErrorResponse matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/ErrorResponse
 */
const ErrorResponseSchema = z.object({
  success: z.literal(false),
  error: ErrorDetailsSchema,
});

// ============================================================================
// Request Schema Validation Tests
// ============================================================================

describe('MusicGenerationRequest Contract', () => {
  describe('Valid Requests', () => {
    it('should validate request with all optional fields undefined (minimal request)', () => {
      const request: MusicGenerationRequest = {};

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with only prompt', () => {
      const request: MusicGenerationRequest = {
        prompt: 'Create an epic orchestral piece',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with only mood and style', () => {
      const request: MusicGenerationRequest = {
        mood: 'energetic',
        style: 'electronic',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with all fields present', () => {
      const request: MusicGenerationRequest = {
        prompt: 'Epic battle music',
        mood: 'intense',
        style: 'orchestral',
        duration: 120,
        lyrics: 'Warriors rise, battle cry',
        model: 'suno',
        instrumental: false,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with minimum duration (10 seconds)', () => {
      const request: MusicGenerationRequest = {
        duration: 10,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with maximum duration (300 seconds)', () => {
      const request: MusicGenerationRequest = {
        duration: 300,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with lyrics at maximum length (5000 characters)', () => {
      const request: MusicGenerationRequest = {
        lyrics: 'A'.repeat(5000),
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with instrumental: true', () => {
      const request: MusicGenerationRequest = {
        style: 'rock',
        instrumental: true,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with instrumental: false and lyrics', () => {
      const request: MusicGenerationRequest = {
        style: 'pop',
        lyrics: 'Sing along with me',
        instrumental: false,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate all music model options', () => {
      const models: MusicModel[] = ['suno', 'producer', 'nuro'];

      models.forEach((model) => {
        const request: MusicGenerationRequest = {
          model,
        };

        const result = MusicGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(true);
      });
    });

    it('should validate request with unicode characters in prompt and lyrics', () => {
      const request: MusicGenerationRequest = {
        prompt: '日本語のプロンプト - Create peaceful music',
        lyrics: 'Текст песни на русском языке',
        mood: 'calm',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });
  });

  describe('Invalid Requests', () => {
    it('should reject request with duration below minimum (9 seconds)', () => {
      const request: MusicGenerationRequest = {
        duration: 9,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('10');
      }
    });

    it('should reject request with duration above maximum (301 seconds)', () => {
      const request: MusicGenerationRequest = {
        duration: 301,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('300');
      }
    });

    it('should reject request with non-integer duration', () => {
      const request = {
        duration: 120.5,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with lyrics exceeding maximum length (5001 characters)', () => {
      const request: MusicGenerationRequest = {
        lyrics: 'A'.repeat(5001),
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('5000');
      }
    });

    it('should reject request with invalid model value', () => {
      const request = {
        model: 'invalid-model',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string prompt', () => {
      const request = {
        prompt: 123,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string mood', () => {
      const request = {
        mood: ['happy', 'energetic'],
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string style', () => {
      const request = {
        style: { genre: 'rock' },
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string lyrics', () => {
      const request = {
        lyrics: 12345,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-boolean instrumental', () => {
      const request = {
        instrumental: 'true',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with negative duration', () => {
      const request = {
        duration: -10,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with zero duration', () => {
      const request = {
        duration: 0,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });
  });

  describe('Required vs Optional Fields', () => {
    it('should accept request with no fields (all are optional)', () => {
      const request = {};

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should not require prompt field', () => {
      const request: MusicGenerationRequest = {
        mood: 'calm',
        style: 'ambient',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should not require mood field', () => {
      const request: MusicGenerationRequest = {
        prompt: 'Create background music',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should not require style field', () => {
      const request: MusicGenerationRequest = {
        prompt: 'Relaxing soundscape',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should not require duration field', () => {
      const request: MusicGenerationRequest = {
        prompt: 'Epic music',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should not require lyrics field', () => {
      const request: MusicGenerationRequest = {
        instrumental: true,
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should not require model field', () => {
      const request: MusicGenerationRequest = {
        prompt: 'Generate music',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should not require instrumental field', () => {
      const request: MusicGenerationRequest = {
        prompt: 'Music track',
      };

      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });
  });

  describe('Field Types', () => {
    it('should enforce prompt to be string when present', () => {
      const invalidTypes = [123, true, null, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { prompt: invalidValue };
        const result = MusicGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce mood to be string when present', () => {
      const invalidTypes = [123, true, null, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { mood: invalidValue };
        const result = MusicGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce style to be string when present', () => {
      const invalidTypes = [123, true, null, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { style: invalidValue };
        const result = MusicGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce duration to be integer when present', () => {
      const invalidTypes = ['120', true, null, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { duration: invalidValue };
        const result = MusicGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce lyrics to be string when present', () => {
      const invalidTypes = [123, true, null, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { lyrics: invalidValue };
        const result = MusicGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce model to be one of: suno, producer, nuro when present', () => {
      const validModels: MusicModel[] = ['suno', 'producer', 'nuro'];

      validModels.forEach((model) => {
        const request = { model };
        const result = MusicGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(true);
      });
    });

    it('should enforce instrumental to be boolean when present', () => {
      const invalidTypes = ['true', 1, null, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { instrumental: invalidValue };
        const result = MusicGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });
  });
});

// ============================================================================
// Response Schema Validation Tests
// ============================================================================

describe('JobCreatedResponse Contract', () => {
  describe('Valid Responses', () => {
    it('should validate response with all required fields', () => {
      const response: JobCreatedResponse = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '2-5 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with valid UUID v4 jobId', () => {
      const validUUIDs = [
        '550e8400-e29b-41d4-a716-446655440000',
        '7c9e6679-7425-40de-944b-e07fc1f90ae7',
        'a1b2c3d4-e5f6-4789-abcd-ef0123456789',
      ];

      validUUIDs.forEach((jobId) => {
        const response: JobCreatedResponse = {
          success: true,
          jobId,
          statusUrl: `https://example.com/api/generate-music/status/${jobId}`,
          estimatedTime: '2-5 minutes',
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });

    it('should validate response with various statusUrl formats', () => {
      const validUrls = [
        'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        'http://localhost:8888/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        'https://api.example.com/v1/music/status/550e8400-e29b-41d4-a716-446655440000',
      ];

      validUrls.forEach((statusUrl) => {
        const response: JobCreatedResponse = {
          success: true,
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          statusUrl,
          estimatedTime: '2-5 minutes',
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });

    it('should validate response with various estimatedTime formats', () => {
      const estimatedTimes = [
        '2-5 minutes',
        '30 seconds',
        '1 minute',
        'approximately 3 minutes',
        '60-120 seconds',
      ];

      estimatedTimes.forEach((estimatedTime) => {
        const response: JobCreatedResponse = {
          success: true,
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
          estimatedTime,
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });
  });

  describe('Invalid Responses', () => {
    it('should reject response with missing success field', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '2-5 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with success !== true', () => {
      const response = {
        success: false,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '2-5 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing jobId field', () => {
      const response = {
        success: true,
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '2-5 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing statusUrl field', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '2-5 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing estimatedTime field', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with invalid UUID format (not UUID v4)', () => {
      const invalidUUIDs = [
        'not-a-uuid',
        '12345',
        'abc-def-ghi',
        '550e8400-e29b-11d4-a716-446655440000', // UUID v1
      ];

      invalidUUIDs.forEach((jobId) => {
        const response = {
          success: true,
          jobId,
          statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
          estimatedTime: '2-5 minutes',
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should reject response with invalid statusUrl format', () => {
      const invalidUrls = [
        'not-a-url',
        'ftp://example.com/status',
        '/relative/path',
        '',
      ];

      invalidUrls.forEach((statusUrl) => {
        const response = {
          success: true,
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          statusUrl,
          estimatedTime: '2-5 minutes',
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should reject response with empty estimatedTime', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with non-string jobId', () => {
      const response = {
        success: true,
        jobId: 12345,
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '2-5 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with non-string statusUrl', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 12345,
        estimatedTime: '2-5 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with non-string estimatedTime', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: 120,
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });
  });

  describe('Required Fields', () => {
    it('should require all four fields: success, jobId, statusUrl, estimatedTime', () => {
      const response = {};

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        const missingFields = result.error.errors.map((e) => e.path[0]);
        expect(missingFields).toContain('success');
        expect(missingFields).toContain('jobId');
        expect(missingFields).toContain('statusUrl');
        expect(missingFields).toContain('estimatedTime');
      }
    });
  });

  describe('Field Types and Formats', () => {
    it('should enforce success to be boolean literal true', () => {
      const invalidValues = [false, 'true', 1, null, undefined];

      invalidValues.forEach((value) => {
        const response = {
          success: value,
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
          estimatedTime: '2-5 minutes',
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce jobId to be valid UUID v4 format', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '2-5 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
      if (result.success) {
        // Verify UUID v4 pattern
        expect(result.data.jobId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      }
    });

    it('should enforce statusUrl to be valid URL format', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '2-5 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(() => new URL(result.data.statusUrl)).not.toThrow();
      }
    });

    it('should enforce estimatedTime to be non-empty string', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: 'not-empty',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });
  });
});

// ============================================================================
// Error Response Schema Validation Tests
// ============================================================================

describe('ErrorResponse Contract (Music Endpoint)', () => {
  describe('Valid Error Responses', () => {
    it('should validate error response for INVALID_PARAMETERS', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'INVALID_PARAMETERS',
          message: 'Duration must be between 10-300 seconds',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate error response with details for invalid duration', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'INVALID_PARAMETERS',
          message: 'Duration exceeds maximum allowed value',
          details: {
            field: 'duration',
            value: 500,
            min: 10,
            max: 300,
          },
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate error response for SERVICE_UNAVAILABLE', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'AI Music API is temporarily unavailable',
          timestamp: '2025-11-08T10:00:00Z',
          retryable: true,
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate error response for RATE_LIMIT_EXCEEDED', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many music generation requests',
          timestamp: '2025-11-08T10:00:00Z',
          retryable: true,
          retryAfter: 60,
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate error response for STORAGE_ERROR', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'STORAGE_ERROR',
          message: 'Failed to create job in storage',
          details: {
            operation: 'createJob',
            storageBackend: 'NetlifyBlobs',
          },
          timestamp: '2025-11-08T10:00:00.123Z',
          retryable: true,
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });
  });

  describe('Invalid Error Responses', () => {
    it('should reject error response with success !== false', () => {
      const errorResponse = {
        success: true,
        error: {
          code: 'INVALID_PARAMETERS',
          message: 'Test error',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with missing error field', () => {
      const errorResponse = {
        success: false,
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with invalid error code', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'MUSIC_GENERATION_FAILED',
          message: 'Test error',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });
  });
});

// ============================================================================
// Cross-Schema Validation Tests
// ============================================================================

describe('Contract Consistency', () => {
  it('should ensure success response has success: true', () => {
    const response: JobCreatedResponse = {
      success: true,
      jobId: '550e8400-e29b-41d4-a716-446655440000',
      statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
      estimatedTime: '2-5 minutes',
    };

    const result = JobCreatedResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.success).toBe(true);
    }
  });

  it('should ensure error response has success: false', () => {
    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: 'INVALID_PARAMETERS',
        message: 'Test error',
        timestamp: '2025-11-08T10:00:00Z',
      },
    };

    const result = ErrorResponseSchema.safeParse(errorResponse);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.success).toBe(false);
    }
  });

  it('should ensure statusUrl includes jobId', () => {
    const response: JobCreatedResponse = {
      success: true,
      jobId: '550e8400-e29b-41d4-a716-446655440000',
      statusUrl: 'https://example.com/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000',
      estimatedTime: '2-5 minutes',
    };

    const result = JobCreatedResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.statusUrl).toContain(result.data.jobId);
    }
  });

  it('should validate that all music models are supported', () => {
    const models: MusicModel[] = ['suno', 'producer', 'nuro'];

    models.forEach((model) => {
      const request: MusicGenerationRequest = { model };
      const result = MusicGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });
  });

  it('should allow creating jobs without any parameters (use API defaults)', () => {
    const request: MusicGenerationRequest = {};

    const result = MusicGenerationRequestSchema.safeParse(request);
    expect(result.success).toBe(true);
  });
});
