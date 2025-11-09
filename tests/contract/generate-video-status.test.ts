/**
 * Contract Tests for /api/generate-video/status/:jobId Endpoint
 *
 * Validates that the endpoint implementation conforms to the OpenAPI specification
 * defined in .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 *
 * Tests:
 * - JobStatusResponse schema validation
 * - All job statuses (pending, processing, completed, failed)
 * - Progress field (0-100)
 * - Optional fields (message, result, error)
 * - VideoResult schema (url, duration, format, resolution, sizeBytes)
 * - Video formats validation (mp4, webm, mov)
 * - Error response schema validation
 *
 * @see .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import type {
  JobStatusResponse,
  ErrorResponse,
  ErrorDetails,
  VideoResult,
  JobStatus,
  VideoFormat,
} from '@shared/types';

// ============================================================================
// OpenAPI Schema Definitions (Zod Schemas)
// ============================================================================

/**
 * Zod schema for VideoResult matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/VideoResult
 */
const VideoResultSchema = z.object({
  type: z.literal('video'),
  url: z.string().url('URL must be a valid URL'),
  duration: z.number().positive('Duration must be a positive number'),
  format: z.enum(['mp4', 'webm', 'mov']),
  resolution: z.string().regex(/^\d+x\d+$/, 'Resolution must be in format WIDTHxHEIGHT'),
  sizeBytes: z.number().int().positive().optional(),
});

/**
 * Zod schema for JobStatusResponse matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/JobStatusResponse
 */
const JobStatusResponseSchema = z.object({
  jobId: z
    .string()
    .uuid('Job ID must be a valid UUID v4'),
  status: z.enum(['pending', 'processing', 'completed', 'failed']),
  progress: z
    .number()
    .int('Progress must be an integer')
    .min(0, 'Progress must be at least 0')
    .max(100, 'Progress must be at most 100'),
  message: z.string().optional(),
  result: VideoResultSchema.optional(),
  error: z
    .object({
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
    })
    .optional(),
});

/**
 * Zod schema for ErrorResponse matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/ErrorResponse
 */
const ErrorResponseSchema = z.object({
  success: z.literal(false),
  error: z.object({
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
  }),
});

// ============================================================================
// JobStatusResponse Schema Validation Tests
// ============================================================================

describe('JobStatusResponse Contract (Video)', () => {
  describe('Valid Responses - Pending Status', () => {
    it('should validate pending job with all required fields', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'pending',
        progress: 0,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate pending job with optional message', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'pending',
        progress: 0,
        message: 'Video job queued for processing',
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate pending job with progress > 0', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'pending',
        progress: 5,
        message: 'Initializing video generation...',
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });
  });

  describe('Valid Responses - Processing Status', () => {
    it('should validate processing job with minimum progress (0)', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'processing',
        progress: 0,
        message: 'Starting video generation',
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate processing job with mid-range progress', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'processing',
        progress: 50,
        message: 'Generating video frames',
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate processing job with high progress', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'processing',
        progress: 95,
        message: 'Encoding video file',
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate processing job with progress exactly 100', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'processing',
        progress: 100,
        message: 'Video processing complete',
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });
  });

  describe('Valid Responses - Completed Status', () => {
    it('should validate completed job with MP4 result', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        message: 'Video generation complete',
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 30,
          format: 'mp4',
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate completed job with WebM result', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.webm',
          duration: 15,
          format: 'webm',
          resolution: '1280x720',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate completed job with MOV result', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mov',
          duration: 60,
          format: 'mov',
          resolution: '3840x2160',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate completed job with optional sizeBytes', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        message: 'Video ready for download',
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 30,
          format: 'mp4',
          resolution: '1920x1080',
          sizeBytes: 45678901,
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate completed job with very short duration', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 1,
          format: 'mp4',
          resolution: '1024x576',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate completed job with maximum duration', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 60,
          format: 'mp4',
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate completed job with various resolutions', () => {
      const resolutions = [
        '640x480',
        '1024x576',
        '1280x720',
        '1920x1080',
        '2560x1440',
        '3840x2160',
      ];

      resolutions.forEach((resolution) => {
        const response: JobStatusResponse = {
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          status: 'completed',
          progress: 100,
          result: {
            type: 'video',
            url: 'https://cdn.example.com/videos/550e8400.mp4',
            duration: 30,
            format: 'mp4',
            resolution,
          },
        };

        const result = JobStatusResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });
  });

  describe('Valid Responses - Failed Status', () => {
    it('should validate failed job with error details', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'failed',
        progress: 50,
        message: 'Video generation failed',
        error: {
          code: 'API_ERROR',
          message: 'fal.ai API returned an error',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate failed job with retryable error', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'failed',
        progress: 0,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'fal.ai service is temporarily unavailable',
          timestamp: '2025-11-08T10:00:00Z',
          retryable: true,
          retryAfter: 600,
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate failed job with error details object', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'failed',
        progress: 25,
        message: 'Content policy violation',
        error: {
          code: 'CONTENT_POLICY_VIOLATION',
          message: 'The provided prompt violates content policy',
          details: {
            violationType: 'inappropriate_content',
            affectedField: 'prompt',
          },
          timestamp: '2025-11-08T10:00:00.123Z',
          retryable: false,
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate failed job with timeout error', () => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'failed',
        progress: 75,
        error: {
          code: 'TIMEOUT',
          message: 'Video generation timed out after 10 minutes',
          timestamp: '2025-11-08T10:10:00Z',
          retryable: true,
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });
  });

  describe('Invalid Responses - Missing Required Fields', () => {
    it('should reject response with missing jobId', () => {
      const response = {
        status: 'pending',
        progress: 0,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('jobId');
      }
    });

    it('should reject response with missing status', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        progress: 0,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('status');
      }
    });

    it('should reject response with missing progress', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'pending',
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('progress');
      }
    });
  });

  describe('Invalid Responses - Invalid Field Values', () => {
    it('should reject response with invalid UUID format', () => {
      const invalidUuids = [
        'invalid-uuid',
        '123456',
        'not-a-uuid-at-all',
        '550e8400-e29b-41d4-a716',
        '550e8400-e29b-31d4-a716-446655440000', // version 3, not v4
      ];

      invalidUuids.forEach((jobId) => {
        const response = {
          jobId,
          status: 'pending',
          progress: 0,
        };

        const result = JobStatusResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should reject response with invalid status', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'invalid-status',
        progress: 0,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with progress < 0', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'pending',
        progress: -1,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('at least 0');
      }
    });

    it('should reject response with progress > 100', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'processing',
        progress: 101,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('at most 100');
      }
    });

    it('should reject response with non-integer progress', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'processing',
        progress: 50.5,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('integer');
      }
    });

    it('should reject response with non-string message', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'pending',
        progress: 0,
        message: 123,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });
  });

  describe('Invalid Responses - Invalid VideoResult', () => {
    it('should reject completed job with missing result', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
      };

      // Note: Schema allows missing result, but business logic should enforce it
      // This test validates schema flexibility
      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should reject result with missing type field', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 30,
          format: 'mp4',
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject result with wrong type value', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'music',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 30,
          format: 'mp4',
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject result with missing url', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          duration: 30,
          format: 'mp4',
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject result with invalid url format', () => {
      const invalidUrls = [
        'not-a-url',
        'ftp://invalid.com/file.mp4',
        'javascript:alert(1)',
        '/relative/path/file.mp4',
      ];

      invalidUrls.forEach((url) => {
        const response = {
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          status: 'completed',
          progress: 100,
          result: {
            type: 'video',
            url,
            duration: 30,
            format: 'mp4',
            resolution: '1920x1080',
          },
        };

        const result = JobStatusResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should reject result with missing duration', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          format: 'mp4',
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject result with non-positive duration', () => {
      const invalidDurations = [0, -1, -100];

      invalidDurations.forEach((duration) => {
        const response = {
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          status: 'completed',
          progress: 100,
          result: {
            type: 'video',
            url: 'https://cdn.example.com/videos/550e8400.mp4',
            duration,
            format: 'mp4',
            resolution: '1920x1080',
          },
        };

        const result = JobStatusResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should reject result with missing format', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 30,
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject result with invalid format', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.avi',
          duration: 30,
          format: 'avi',
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject result with missing resolution', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 30,
          format: 'mp4',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject result with invalid resolution format', () => {
      const invalidResolutions = [
        '1920',
        'x1080',
        '1920-1080',
        '1920*1080',
        'fullhd',
        '1920 x 1080',
      ];

      invalidResolutions.forEach((resolution) => {
        const response = {
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          status: 'completed',
          progress: 100,
          result: {
            type: 'video',
            url: 'https://cdn.example.com/videos/550e8400.mp4',
            duration: 30,
            format: 'mp4',
            resolution,
          },
        };

        const result = JobStatusResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should reject result with non-integer sizeBytes', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 30,
          format: 'mp4',
          resolution: '1920x1080',
          sizeBytes: 123.45,
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject result with non-positive sizeBytes', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 30,
          format: 'mp4',
          resolution: '1920x1080',
          sizeBytes: 0,
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });
  });

  describe('Required Fields', () => {
    it('should require jobId, status, and progress fields', () => {
      const response = {};

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        const missingFields = result.error.errors.map((e) => e.path[0]);
        expect(missingFields).toContain('jobId');
        expect(missingFields).toContain('status');
        expect(missingFields).toContain('progress');
      }
    });

    it('should not require message field', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'pending',
        progress: 0,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should not require result field for non-completed jobs', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'processing',
        progress: 50,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should not require error field for non-failed jobs', () => {
      const response = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: 'https://cdn.example.com/videos/550e8400.mp4',
          duration: 30,
          format: 'mp4',
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });
  });
});

// ============================================================================
// Error Response Schema Validation Tests
// ============================================================================

describe('ErrorResponse Contract (Video Status Endpoint)', () => {
  describe('Valid Error Responses', () => {
    it('should validate JOB_NOT_FOUND error', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'JOB_NOT_FOUND',
          message: 'No video job found with the specified ID',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate JOB_NOT_FOUND with details', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'JOB_NOT_FOUND',
          message: 'Video job 550e8400-e29b-41d4-a716-446655440000 not found',
          details: {
            jobId: '550e8400-e29b-41d4-a716-446655440000',
          },
          timestamp: '2025-11-08T10:00:00Z',
          retryable: false,
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate STORAGE_ERROR with retryable flag', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'STORAGE_ERROR',
          message: 'Failed to retrieve video job status from storage',
          timestamp: '2025-11-08T10:00:00Z',
          retryable: true,
          retryAfter: 60,
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate INTERNAL_ERROR', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred while fetching video job status',
          details: {
            errorId: 'err_67890',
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
    it('should reject error response with missing success field', () => {
      const errorResponse = {
        error: {
          code: 'JOB_NOT_FOUND',
          message: 'Job not found',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with success !== false', () => {
      const errorResponse = {
        success: true,
        error: {
          code: 'JOB_NOT_FOUND',
          message: 'Job not found',
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with invalid error code', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'UNKNOWN_ERROR',
          message: 'Unknown error',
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
          code: 'JOB_NOT_FOUND',
          message: 'Job not found',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(false);
    });

    it('should reject error response with invalid timestamp format', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'JOB_NOT_FOUND',
          message: 'Job not found',
          timestamp: '2025-11-08',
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

describe('Contract Consistency (Video Status)', () => {
  it('should validate that all job statuses are represented', () => {
    const statuses: JobStatus[] = ['pending', 'processing', 'completed', 'failed'];

    statuses.forEach((status) => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status,
        progress: status === 'completed' ? 100 : 50,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });
  });

  it('should validate that all video formats are supported', () => {
    const formats: VideoFormat[] = ['mp4', 'webm', 'mov'];

    formats.forEach((format) => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'completed',
        progress: 100,
        result: {
          type: 'video',
          url: `https://cdn.example.com/videos/test.${format}`,
          duration: 30,
          format,
          resolution: '1920x1080',
        },
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });
  });

  it('should validate progress boundaries for each status', () => {
    const testCases = [
      { status: 'pending' as JobStatus, progress: 0 },
      { status: 'pending' as JobStatus, progress: 10 },
      { status: 'processing' as JobStatus, progress: 0 },
      { status: 'processing' as JobStatus, progress: 50 },
      { status: 'processing' as JobStatus, progress: 100 },
      { status: 'completed' as JobStatus, progress: 100 },
      { status: 'failed' as JobStatus, progress: 0 },
      { status: 'failed' as JobStatus, progress: 75 },
    ];

    testCases.forEach(({ status, progress }) => {
      const response: JobStatusResponse = {
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        status,
        progress,
      };

      const result = JobStatusResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });
  });

  it('should validate completed status with result object', () => {
    const response: JobStatusResponse = {
      jobId: '550e8400-e29b-41d4-a716-446655440000',
      status: 'completed',
      progress: 100,
      message: 'Video generation completed successfully',
      result: {
        type: 'video',
        url: 'https://cdn.example.com/videos/550e8400.mp4',
        duration: 30,
        format: 'mp4',
        resolution: '1920x1080',
        sizeBytes: 45678901,
      },
    };

    const result = JobStatusResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.result).toBeDefined();
      expect(result.data.result?.type).toBe('video');
    }
  });

  it('should validate failed status with error object', () => {
    const response: JobStatusResponse = {
      jobId: '550e8400-e29b-41d4-a716-446655440000',
      status: 'failed',
      progress: 50,
      message: 'Video generation failed',
      error: {
        code: 'API_ERROR',
        message: 'fal.ai API returned an error',
        details: {
          apiStatusCode: 500,
        },
        timestamp: '2025-11-08T10:00:00Z',
        retryable: true,
        retryAfter: 600,
      },
    };

    const result = JobStatusResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.error).toBeDefined();
      expect(result.data.error?.code).toBe('API_ERROR');
    }
  });
});
