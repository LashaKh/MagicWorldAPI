/**
 * Contract Tests for /api/generate-video Endpoint
 *
 * Validates that the endpoint implementation conforms to the OpenAPI specification
 * defined in .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 *
 * Tests:
 * - Request schema validation (VideoGenerationRequest)
 * - Response schema validation (JobCreatedResponse)
 * - Error response schema validation
 * - Required vs optional fields (prompt is required, duration and webhookUrl are optional)
 * - Field types and formats
 * - Duration range validation (3-30 seconds)
 * - Webhook URL validation (must be valid URL)
 *
 * @see .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import type {
  VideoGenerationRequest,
  JobCreatedResponse,
  ErrorResponse,
} from '@shared/types';

// ============================================================================
// OpenAPI Schema Definitions (Zod Schemas)
// ============================================================================

/**
 * Zod schema for VideoGenerationRequest matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/VideoGenerationRequest
 */
const VideoGenerationRequestSchema = z.object({
  prompt: z
    .string()
    .min(1, 'Prompt must have at least 1 character')
    .max(1000, 'Prompt must not exceed 1000 characters'),
  duration: z
    .number()
    .int()
    .min(3, 'Duration must be at least 3 seconds')
    .max(30, 'Duration must not exceed 30 seconds')
    .optional(),
  webhookUrl: z
    .string()
    .url({ message: 'webhookUrl must be a valid URL' })
    .regex(/^https?:\/\//, 'webhookUrl must be an absolute HTTP/HTTPS URL')
    .optional(),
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

describe('VideoGenerationRequest Contract', () => {
  describe('Valid Requests', () => {
    it('should validate request with required prompt field only', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A person dancing in a colorful room',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with minimum length prompt (1 character)', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with maximum length prompt (1000 characters)', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A'.repeat(1000),
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with prompt and duration', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A scenic mountain landscape with moving clouds',
        duration: 10,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with minimum duration (3 seconds)', () => {
      const request: VideoGenerationRequest = {
        prompt: 'Quick animation',
        duration: 3,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with maximum duration (30 seconds)', () => {
      const request: VideoGenerationRequest = {
        prompt: 'Long video animation',
        duration: 30,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with webhookUrl', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A person walking through a forest',
        webhookUrl: 'https://example.com/webhook',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with all fields present', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A futuristic city with flying cars',
        duration: 15,
        webhookUrl: 'https://api.example.com/webhooks/video-complete',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with special characters in prompt', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A sunset with colors: red, orange, yellow (#FF6600) & blue!',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with unicode characters', () => {
      const request: VideoGenerationRequest = {
        prompt: '日本語のプロンプト - A beautiful sakura tree in the wind',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with various webhook URL formats', () => {
      const validWebhookUrls = [
        'https://example.com/webhook',
        'http://localhost:8888/callback',
        'https://api.example.com/v1/webhooks/video-complete',
        'https://webhooks.example.com/notifications?source=video',
      ];

      validWebhookUrls.forEach((webhookUrl) => {
        const request: VideoGenerationRequest = {
          prompt: 'Test video',
          webhookUrl,
        };

        const result = VideoGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(true);
      });
    });
  });

  describe('Invalid Requests', () => {
    it('should reject request with missing prompt field', () => {
      const request = {} as VideoGenerationRequest;

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('prompt');
      }
    });

    it('should reject request with empty prompt string', () => {
      const request: VideoGenerationRequest = {
        prompt: '',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('at least 1');
      }
    });

    it('should reject request with prompt exceeding max length (1001 characters)', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A'.repeat(1001),
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('1000');
      }
    });

    it('should reject request with duration below minimum (2 seconds)', () => {
      const request: VideoGenerationRequest = {
        prompt: 'Quick video',
        duration: 2,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('3');
      }
    });

    it('should reject request with duration above maximum (31 seconds)', () => {
      const request: VideoGenerationRequest = {
        prompt: 'Long video',
        duration: 31,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('30');
      }
    });

    it('should reject request with non-integer duration', () => {
      const request = {
        prompt: 'Test video',
        duration: 10.5,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with negative duration', () => {
      const request = {
        prompt: 'Test video',
        duration: -5,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with zero duration', () => {
      const request = {
        prompt: 'Test video',
        duration: 0,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with invalid webhook URL format', () => {
      const invalidWebhookUrls = [
        'not-a-url',
        'ftp://example.com/webhook',
        '/relative/path',
        'javascript:alert(1)',
        '',
      ];

      invalidWebhookUrls.forEach((webhookUrl) => {
        const request = {
          prompt: 'Test video',
          webhookUrl,
        };

        const result = VideoGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });

    it('should reject request with non-string prompt (number)', () => {
      const request = {
        prompt: 123,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string prompt (null)', () => {
      const request = {
        prompt: null,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string prompt (array)', () => {
      const request = {
        prompt: ['test', 'prompt'],
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string prompt (object)', () => {
      const request = {
        prompt: { text: 'test prompt' },
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string duration', () => {
      const request = {
        prompt: 'Test video',
        duration: '10',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string webhookUrl (number)', () => {
      const request = {
        prompt: 'Test video',
        webhookUrl: 12345,
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });
  });

  describe('Required vs Optional Fields', () => {
    it('should require prompt field to be present', () => {
      const request = {};

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        const errors = result.error.errors.map((e) => e.path[0]);
        expect(errors).toContain('prompt');
      }
    });

    it('should not require duration field', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A beautiful landscape',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should not require webhookUrl field', () => {
      const request: VideoGenerationRequest = {
        prompt: 'A person walking',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should accept request with only prompt (duration and webhookUrl omitted)', () => {
      const request: VideoGenerationRequest = {
        prompt: 'Minimal request with only required field',
      };

      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });
  });

  describe('Field Types', () => {
    it('should enforce prompt to be a string type', () => {
      const invalidTypes = [123, true, null, undefined, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { prompt: invalidValue };
        const result = VideoGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce duration to be integer when present', () => {
      const invalidTypes = ['10', true, null, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { prompt: 'Test', duration: invalidValue };
        const result = VideoGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce webhookUrl to be string when present', () => {
      const invalidTypes = [123, true, null, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { prompt: 'Test', webhookUrl: invalidValue };
        const result = VideoGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });
  });
});

// ============================================================================
// Response Schema Validation Tests
// ============================================================================

describe('JobCreatedResponse Contract (Video Endpoint)', () => {
  describe('Valid Responses', () => {
    it('should validate response with all required fields', () => {
      const response: JobCreatedResponse = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '5-10 minutes',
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
          statusUrl: `https://example.com/api/generate-video/status/${jobId}`,
          estimatedTime: '5-10 minutes',
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });

    it('should validate response with various statusUrl formats', () => {
      const validUrls = [
        'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        'http://localhost:8888/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        'https://api.example.com/v1/video/status/550e8400-e29b-41d4-a716-446655440000',
      ];

      validUrls.forEach((statusUrl) => {
        const response: JobCreatedResponse = {
          success: true,
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          statusUrl,
          estimatedTime: '5-10 minutes',
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });

    it('should validate response with various estimatedTime formats', () => {
      const estimatedTimes = [
        '5-10 minutes',
        '2 minutes',
        '30-60 seconds',
        'approximately 5 minutes',
        '300 seconds',
      ];

      estimatedTimes.forEach((estimatedTime) => {
        const response: JobCreatedResponse = {
          success: true,
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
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
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '5-10 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with success !== true', () => {
      const response = {
        success: false,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '5-10 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing jobId field', () => {
      const response = {
        success: true,
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '5-10 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing statusUrl field', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '5-10 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing estimatedTime field', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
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
          statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
          estimatedTime: '5-10 minutes',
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
          estimatedTime: '5-10 minutes',
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should reject response with empty estimatedTime', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with non-string jobId', () => {
      const response = {
        success: true,
        jobId: 12345,
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '5-10 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with non-string statusUrl', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 12345,
        estimatedTime: '5-10 minutes',
      };

      const result = JobCreatedResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with non-string estimatedTime', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: 300,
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
          statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
          estimatedTime: '5-10 minutes',
        };

        const result = JobCreatedResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce jobId to be valid UUID v4 format', () => {
      const response = {
        success: true,
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '5-10 minutes',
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
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
        estimatedTime: '5-10 minutes',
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
        statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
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

describe('ErrorResponse Contract (Video Endpoint)', () => {
  describe('Valid Error Responses', () => {
    it('should validate error response for INVALID_PROMPT', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'INVALID_PROMPT',
          message: 'Prompt is required and must be between 1-1000 characters',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate error response for INVALID_PARAMETERS with duration details', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'INVALID_PARAMETERS',
          message: 'Duration must be between 3-30 seconds',
          details: {
            field: 'duration',
            value: 45,
            min: 3,
            max: 30,
          },
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate error response for INVALID_PARAMETERS with webhookUrl details', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'INVALID_PARAMETERS',
          message: 'Invalid webhook URL format',
          details: {
            field: 'webhookUrl',
            value: 'not-a-url',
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
          message: 'fal.ai video generation service is temporarily unavailable',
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
          message: 'Too many video generation requests',
          timestamp: '2025-11-08T10:00:00Z',
          retryable: true,
          retryAfter: 120,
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
          message: 'Failed to create video job in storage',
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

    it('should validate error response for CONTENT_POLICY_VIOLATION', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'CONTENT_POLICY_VIOLATION',
          message: 'The video prompt violates content policy',
          details: {
            reason: 'inappropriate content detected',
          },
          timestamp: '2025-11-08T10:00:00Z',
          retryable: false,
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
          code: 'VIDEO_GENERATION_FAILED',
          message: 'Test error',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with missing message', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'INVALID_PROMPT',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with missing timestamp', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'INVALID_PROMPT',
          message: 'Test error',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with invalid timestamp format', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'INVALID_PROMPT',
          message: 'Test error',
          timestamp: '2025-11-08',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with non-boolean retryable', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'Test error',
          timestamp: '2025-11-08T10:00:00Z',
          retryable: 'true',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with non-integer retryAfter', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Test error',
          timestamp: '2025-11-08T10:00:00Z',
          retryAfter: 30.5,
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });
  });

  describe('Required Fields', () => {
    it('should require success, error.code, error.message, error.timestamp', () => {
      const errorResponse = {
        success: false,
        error: {},
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.errors.map((e) => e.path.join('.'));
        expect(paths).toContain('error.code');
        expect(paths).toContain('error.message');
        expect(paths).toContain('error.timestamp');
      }
    });
  });

  describe('Field Types', () => {
    it('should enforce success to be boolean literal false', () => {
      const invalidValues = [true, 'false', 0, null, undefined];

      invalidValues.forEach((value) => {
        const errorResponse = {
          success: value,
          error: {
            code: 'INVALID_PROMPT',
            message: 'Test error',
            timestamp: '2025-11-08T10:00:00Z',
          },
        };

        const result = ErrorResponseSchema.safeParse(errorResponse);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce code to be one of the defined error codes', () => {
      const invalidCodes = ['CUSTOM_ERROR', 'BAD_REQUEST', 'NOT_FOUND', ''];

      invalidCodes.forEach((code) => {
        const errorResponse = {
          success: false,
          error: {
            code,
            message: 'Test error',
            timestamp: '2025-11-08T10:00:00Z',
          },
        };

        const result = ErrorResponseSchema.safeParse(errorResponse);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce message to be string', () => {
      const invalidMessages = [123, true, null, undefined, [], {}];

      invalidMessages.forEach((message) => {
        const errorResponse = {
          success: false,
          error: {
            code: 'INVALID_PROMPT',
            message,
            timestamp: '2025-11-08T10:00:00Z',
          },
        };

        const result = ErrorResponseSchema.safeParse(errorResponse);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce timestamp to be ISO 8601 date-time string', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'INVALID_PROMPT',
          message: 'Test error',
          timestamp: 'invalid-timestamp',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('ISO 8601');
      }
    });

    it('should enforce retryAfter to be integer when present', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Test error',
          timestamp: '2025-11-08T10:00:00Z',
          retryAfter: '60',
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
      statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
      estimatedTime: '5-10 minutes',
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
      statusUrl: 'https://example.com/api/generate-video/status/550e8400-e29b-41d4-a716-446655440000',
      estimatedTime: '5-10 minutes',
    };

    const result = JobCreatedResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.statusUrl).toContain(result.data.jobId);
    }
  });

  it('should validate duration range matches validation schema (3-30 seconds)', () => {
    const validDurations = [3, 5, 10, 15, 20, 25, 30];

    validDurations.forEach((duration) => {
      const request: VideoGenerationRequest = {
        prompt: 'Test video',
        duration,
      };
      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    const invalidDurations = [2, 31, 0, -1, 100];

    invalidDurations.forEach((duration) => {
      const request = {
        prompt: 'Test video',
        duration,
      };
      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });
  });

  it('should validate webhook URLs are proper HTTP/HTTPS URLs', () => {
    const validWebhooks = [
      'https://example.com/webhook',
      'http://localhost:8888/callback',
    ];

    validWebhooks.forEach((webhookUrl) => {
      const request: VideoGenerationRequest = {
        prompt: 'Test video',
        webhookUrl,
      };
      const result = VideoGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
      if (result.success && result.data.webhookUrl) {
        expect(() => new URL(result.data.webhookUrl)).not.toThrow();
      }
    });
  });
});
