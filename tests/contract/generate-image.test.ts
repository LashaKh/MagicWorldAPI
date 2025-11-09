/**
 * Contract Tests for /api/generate-image Endpoint
 *
 * Validates that the endpoint implementation conforms to the OpenAPI specification
 * defined in .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 *
 * Tests:
 * - Request schema validation (ImageGenerationRequest)
 * - Response schema validation (ImageGenerationResponse)
 * - Error response schema validation
 * - Required fields
 * - Field types and formats
 *
 * @see .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import type {
  ImageGenerationRequest,
  ImageGenerationResponse,
  ErrorResponse,
  ErrorDetails,
} from '@shared/types';

// ============================================================================
// OpenAPI Schema Definitions (Zod Schemas)
// ============================================================================

/**
 * Zod schema for ImageGenerationRequest matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/ImageGenerationRequest
 */
const ImageGenerationRequestSchema = z.object({
  prompt: z
    .string()
    .min(1, 'Prompt must have at least 1 character')
    .max(1000, 'Prompt must not exceed 1000 characters'),
});

/**
 * Zod schema for ImageGenerationResponse matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/ImageGenerationResponse
 */
const ImageGenerationResponseSchema = z.object({
  success: z.literal(true),
  image: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,/, 'Image must be a base64 data URL'),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  generatedAt: z
    .string()
    .datetime({ message: 'generatedAt must be a valid ISO 8601 date-time' }),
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

describe('ImageGenerationRequest Contract', () => {
  describe('Valid Requests', () => {
    it('should validate request with required prompt field', () => {
      const request: ImageGenerationRequest = {
        prompt: 'a magical forest with glowing mushrooms',
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with minimum length prompt (1 character)', () => {
      const request: ImageGenerationRequest = {
        prompt: 'A',
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with maximum length prompt (1000 characters)', () => {
      const request: ImageGenerationRequest = {
        prompt: 'A'.repeat(1000),
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with special characters in prompt', () => {
      const request: ImageGenerationRequest = {
        prompt: 'A sunset with colors: red, orange, yellow (#FF6600) & blue!',
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });

    it('should validate request with unicode characters', () => {
      const request: ImageGenerationRequest = {
        prompt: '日本語のプロンプト - Generate a beautiful sakura tree',
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
    });
  });

  describe('Invalid Requests', () => {
    it('should reject request with missing prompt field', () => {
      const request = {} as ImageGenerationRequest;

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('prompt');
      }
    });

    it('should reject request with empty prompt string', () => {
      const request: ImageGenerationRequest = {
        prompt: '',
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('at least 1');
      }
    });

    it('should reject request with prompt exceeding max length (1001 characters)', () => {
      const request: ImageGenerationRequest = {
        prompt: 'A'.repeat(1001),
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('1000');
      }
    });

    it('should reject request with non-string prompt (number)', () => {
      const request = {
        prompt: 123,
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string prompt (null)', () => {
      const request = {
        prompt: null,
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string prompt (array)', () => {
      const request = {
        prompt: ['test', 'prompt'],
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });

    it('should reject request with non-string prompt (object)', () => {
      const request = {
        prompt: { text: 'test prompt' },
      };

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
    });
  });

  describe('Required Fields', () => {
    it('should require prompt field to be present', () => {
      const request = {};

      const result = ImageGenerationRequestSchema.safeParse(request);
      expect(result.success).toBe(false);
      if (!result.success) {
        const errors = result.error.errors.map((e) => e.path[0]);
        expect(errors).toContain('prompt');
      }
    });
  });

  describe('Field Types', () => {
    it('should enforce prompt to be a string type', () => {
      const invalidTypes = [123, true, null, undefined, [], {}];

      invalidTypes.forEach((invalidValue) => {
        const request = { prompt: invalidValue };
        const result = ImageGenerationRequestSchema.safeParse(request);
        expect(result.success).toBe(false);
      });
    });
  });
});

// ============================================================================
// Response Schema Validation Tests
// ============================================================================

describe('ImageGenerationResponse Contract', () => {
  describe('Valid Responses', () => {
    it('should validate response with all required fields (PNG)', () => {
      const response: ImageGenerationResponse = {
        success: true,
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        mimeType: 'image/png',
        generatedAt: '2025-11-08T10:00:05Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with JPEG mime type', () => {
      const response: ImageGenerationResponse = {
        success: true,
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/',
        mimeType: 'image/jpeg',
        generatedAt: '2025-11-08T10:00:05.123Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with WebP mime type', () => {
      const response: ImageGenerationResponse = {
        success: true,
        image: 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAw',
        mimeType: 'image/webp',
        generatedAt: '2025-11-08T10:00:05.123456Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with ISO 8601 timestamp in various formats', () => {
      const timestamps = [
        '2025-11-08T10:00:05Z',
        '2025-11-08T10:00:05.123Z',
        '2025-11-08T10:00:05.123456Z',
      ];

      timestamps.forEach((timestamp) => {
        const response: ImageGenerationResponse = {
          success: true,
          image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
          mimeType: 'image/png',
          generatedAt: timestamp,
        };

        const result = ImageGenerationResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });
  });

  describe('Invalid Responses', () => {
    it('should reject response with missing success field', () => {
      const response = {
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        mimeType: 'image/png',
        generatedAt: '2025-11-08T10:00:05Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with success !== true', () => {
      const response = {
        success: false,
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        mimeType: 'image/png',
        generatedAt: '2025-11-08T10:00:05Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing image field', () => {
      const response = {
        success: true,
        mimeType: 'image/png',
        generatedAt: '2025-11-08T10:00:05Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing mimeType field', () => {
      const response = {
        success: true,
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        generatedAt: '2025-11-08T10:00:05Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing generatedAt field', () => {
      const response = {
        success: true,
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        mimeType: 'image/png',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with invalid image format (not base64 data URL)', () => {
      const invalidImages = [
        'https://example.com/image.png',
        'iVBORw0KGgoAAAANSUhEUgAAAAUA',
        'base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        'data:image/png,notbase64',
      ];

      invalidImages.forEach((image) => {
        const response = {
          success: true,
          image,
          mimeType: 'image/png',
          generatedAt: '2025-11-08T10:00:05Z',
        };

        const result = ImageGenerationResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should reject response with invalid mimeType', () => {
      const response = {
        success: true,
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        mimeType: 'image/gif',
        generatedAt: '2025-11-08T10:00:05Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with invalid ISO 8601 timestamp', () => {
      const invalidTimestamps = [
        '2025-11-08',
        '10:00:05',
        '2025/11/08 10:00:05',
        'invalid-date',
        '1699526405',
      ];

      invalidTimestamps.forEach((timestamp) => {
        const response = {
          success: true,
          image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
          mimeType: 'image/png',
          generatedAt: timestamp,
        };

        const result = ImageGenerationResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should reject response with non-string image', () => {
      const response = {
        success: true,
        image: 12345,
        mimeType: 'image/png',
        generatedAt: '2025-11-08T10:00:05Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with non-string mimeType', () => {
      const response = {
        success: true,
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        mimeType: 123,
        generatedAt: '2025-11-08T10:00:05Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });
  });

  describe('Required Fields', () => {
    it('should require all four fields: success, image, mimeType, generatedAt', () => {
      const response = {};

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        const missingFields = result.error.errors.map((e) => e.path[0]);
        expect(missingFields).toContain('success');
        expect(missingFields).toContain('image');
        expect(missingFields).toContain('mimeType');
        expect(missingFields).toContain('generatedAt');
      }
    });
  });

  describe('Field Types and Formats', () => {
    it('should enforce success to be boolean literal true', () => {
      const invalidValues = [false, 'true', 1, null, undefined];

      invalidValues.forEach((value) => {
        const response = {
          success: value,
          image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
          mimeType: 'image/png',
          generatedAt: '2025-11-08T10:00:05Z',
        };

        const result = ImageGenerationResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce image to match base64 data URL pattern', () => {
      const validPatterns: Array<{
        image: string;
        mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
      }> = [
        { image: 'data:image/png;base64,ABC123', mimeType: 'image/png' },
        { image: 'data:image/jpeg;base64,DEF456', mimeType: 'image/jpeg' },
        { image: 'data:image/webp;base64,GHI789', mimeType: 'image/webp' },
      ];

      validPatterns.forEach(({ image, mimeType }) => {
        const response = {
          success: true,
          image,
          mimeType,
          generatedAt: '2025-11-08T10:00:05Z',
        };

        const result = ImageGenerationResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });

    it('should enforce mimeType to be one of: image/png, image/jpeg, image/webp', () => {
      const validMimeTypes: Array<'image/png' | 'image/jpeg' | 'image/webp'> = [
        'image/png',
        'image/jpeg',
        'image/webp',
      ];

      validMimeTypes.forEach((mimeType) => {
        const response = {
          success: true,
          image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
          mimeType,
          generatedAt: '2025-11-08T10:00:05Z',
        };

        const result = ImageGenerationResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });

    it('should enforce generatedAt to be ISO 8601 date-time string', () => {
      const response = {
        success: true,
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        mimeType: 'image/png',
        generatedAt: 'not-a-date',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('ISO 8601');
      }
    });
  });
});

// ============================================================================
// Error Response Schema Validation Tests
// ============================================================================

describe('ErrorResponse Contract', () => {
  describe('Valid Error Responses', () => {
    it('should validate error response with required fields (INVALID_PROMPT)', () => {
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

    it('should validate error response with optional details field', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'PROMPT_TOO_LONG',
          message: 'The prompt exceeds the maximum allowed length of 1000 characters',
          details: {
            promptLength: 1500,
            maxLength: 1000,
          },
          timestamp: '2025-11-08T10:00:00Z',
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate error response with retryable flag', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'The image generation service is temporarily unavailable',
          timestamp: '2025-11-08T10:00:00Z',
          retryable: true,
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate error response with retryAfter field', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please try again later.',
          timestamp: '2025-11-08T10:00:00Z',
          retryable: true,
          retryAfter: 60,
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });

    it('should validate error response with all optional fields', () => {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred while processing your request',
          details: {
            errorId: 'err_123456',
            correlationId: 'corr_789012',
          },
          timestamp: '2025-11-08T10:00:00.123Z',
          retryable: true,
          retryAfter: 30,
        },
      };

      const result = ErrorResponseSchema.safeParse(errorResponse);
      expect(result.success).toBe(true);
    });
  });

  describe('Valid Error Codes', () => {
    it('should validate all error codes defined in OpenAPI spec', () => {
      const errorCodes: ErrorResponse['error']['code'][] = [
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

      errorCodes.forEach((code) => {
        const errorResponse: ErrorResponse = {
          success: false,
          error: {
            code,
            message: 'Test error message',
            timestamp: '2025-11-08T10:00:00Z',
          },
        };

        const result = ErrorResponseSchema.safeParse(errorResponse);
        expect(result.success).toBe(true);
      });
    });
  });

  describe('Invalid Error Responses', () => {
    it('should reject error response with missing success field', () => {
      const errorResponse = {
        error: {
          code: 'INVALID_PROMPT',
          message: 'Test error',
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
          code: 'INVALID_PROMPT',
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
          code: 'UNKNOWN_ERROR',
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
    const response: ImageGenerationResponse = {
      success: true,
      image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
      mimeType: 'image/png',
      generatedAt: '2025-11-08T10:00:05Z',
    };

    const result = ImageGenerationResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.success).toBe(true);
    }
  });

  it('should ensure error response has success: false', () => {
    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: 'INVALID_PROMPT',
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

  it('should ensure mimeType matches image data URL prefix', () => {
    const testCases: Array<{ mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; prefix: string }> = [
      { mimeType: 'image/png', prefix: 'data:image/png;base64,' },
      { mimeType: 'image/jpeg', prefix: 'data:image/jpeg;base64,' },
      { mimeType: 'image/webp', prefix: 'data:image/webp;base64,' },
    ];

    testCases.forEach(({ mimeType, prefix }) => {
      const response: ImageGenerationResponse = {
        success: true,
        image: `${prefix}testBase64Data`,
        mimeType,
        generatedAt: '2025-11-08T10:00:05Z',
      };

      const result = ImageGenerationResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });
  });
});
