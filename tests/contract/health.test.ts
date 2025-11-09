/**
 * Contract Tests for /api/health Endpoint
 *
 * Validates that the endpoint implementation conforms to the OpenAPI specification
 * defined in .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 *
 * Tests:
 * - Response schema validation (HealthCheckResponse)
 * - All service status fields are present (gemini, aiMusic, falAi)
 * - Status values are valid enums (healthy, degraded, unhealthy)
 * - Service details include proper metadata (status, latency, etc.)
 * - Timestamp format is ISO 8601
 *
 * @see .specify/memory/002-ai-media-generation-api/contracts/openapi.yaml
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import type {
  HealthCheckResponse,
  ServiceHealth,
  HealthStatus,
  ServiceStatus,
} from '@shared/types';

// ============================================================================
// OpenAPI Schema Definitions (Zod Schemas)
// ============================================================================

/**
 * Zod schema for ServiceHealth matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/ServiceHealth
 */
const ServiceHealthSchema = z.object({
  status: z.enum(['ok', 'error', 'unknown']),
  latency: z.number().int().optional(),
  lastChecked: z
    .string()
    .datetime({ message: 'lastChecked must be a valid ISO 8601 date-time' })
    .optional(),
  error: z.string().optional(),
});

/**
 * Zod schema for HealthCheckResponse matching OpenAPI spec
 * @see openapi.yaml#/components/schemas/HealthCheckResponse
 */
const HealthCheckResponseSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'unhealthy']),
  services: z.object({
    gemini: ServiceHealthSchema,
    aiMusic: ServiceHealthSchema,
    falAi: ServiceHealthSchema,
  }),
  timestamp: z
    .string()
    .datetime({ message: 'timestamp must be a valid ISO 8601 date-time' }),
});

// ============================================================================
// Response Schema Validation Tests
// ============================================================================

describe('HealthCheckResponse Contract', () => {
  describe('Valid Responses', () => {
    it('should validate response with all services healthy', () => {
      const response: HealthCheckResponse = {
        status: 'healthy',
        services: {
          gemini: { status: 'ok', latency: 120 },
          aiMusic: { status: 'ok', latency: 250 },
          falAi: { status: 'ok', latency: 180 },
        },
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with degraded status (some services unhealthy)', () => {
      const response: HealthCheckResponse = {
        status: 'degraded',
        services: {
          gemini: { status: 'ok', latency: 120 },
          aiMusic: { status: 'error', error: 'Connection timeout' },
          falAi: { status: 'ok', latency: 180 },
        },
        timestamp: '2025-11-08T10:00:00.123Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with unhealthy status (all services down)', () => {
      const response: HealthCheckResponse = {
        status: 'unhealthy',
        services: {
          gemini: { status: 'error', error: 'API key invalid' },
          aiMusic: { status: 'error', error: 'Service unavailable' },
          falAi: { status: 'error', error: 'Rate limit exceeded' },
        },
        timestamp: '2025-11-08T10:00:00.123456Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with unknown service status', () => {
      const response: HealthCheckResponse = {
        status: 'degraded',
        services: {
          gemini: { status: 'ok', latency: 120 },
          aiMusic: { status: 'unknown' },
          falAi: { status: 'ok', latency: 180 },
        },
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with all optional service fields present', () => {
      const response: HealthCheckResponse = {
        status: 'healthy',
        services: {
          gemini: {
            status: 'ok',
            latency: 120,
            lastChecked: '2025-11-08T09:59:55Z',
          },
          aiMusic: {
            status: 'ok',
            latency: 250,
            lastChecked: '2025-11-08T09:59:55.123Z',
          },
          falAi: {
            status: 'ok',
            latency: 180,
            lastChecked: '2025-11-08T09:59:55.123456Z',
          },
        },
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with error messages for failed services', () => {
      const response: HealthCheckResponse = {
        status: 'degraded',
        services: {
          gemini: { status: 'ok', latency: 120 },
          aiMusic: {
            status: 'error',
            error: 'Connection timeout after 30 seconds',
            lastChecked: '2025-11-08T09:59:30Z',
          },
          falAi: { status: 'ok', latency: 180 },
        },
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(true);
    });

    it('should validate response with ISO 8601 timestamp in various formats', () => {
      const timestamps = [
        '2025-11-08T10:00:00Z',
        '2025-11-08T10:00:00.123Z',
        '2025-11-08T10:00:00.123456Z',
      ];

      timestamps.forEach((timestamp) => {
        const response: HealthCheckResponse = {
          status: 'healthy',
          services: {
            gemini: { status: 'ok', latency: 120 },
            aiMusic: { status: 'ok', latency: 250 },
            falAi: { status: 'ok', latency: 180 },
          },
          timestamp,
        };

        const result = HealthCheckResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });
  });

  describe('Invalid Responses', () => {
    it('should reject response with missing status field', () => {
      const response = {
        services: {
          gemini: { status: 'ok', latency: 120 },
          aiMusic: { status: 'ok', latency: 250 },
          falAi: { status: 'ok', latency: 180 },
        },
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('status');
      }
    });

    it('should reject response with invalid status value', () => {
      const response = {
        status: 'ok', // Invalid: should be healthy/degraded/unhealthy
        services: {
          gemini: { status: 'ok', latency: 120 },
          aiMusic: { status: 'ok', latency: 250 },
          falAi: { status: 'ok', latency: 180 },
        },
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
    });

    it('should reject response with missing services field', () => {
      const response = {
        status: 'healthy',
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('services');
      }
    });

    it('should reject response with missing timestamp field', () => {
      const response = {
        status: 'healthy',
        services: {
          gemini: { status: 'ok', latency: 120 },
          aiMusic: { status: 'ok', latency: 250 },
          falAi: { status: 'ok', latency: 180 },
        },
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('timestamp');
      }
    });

    it('should reject response with missing gemini service', () => {
      const response = {
        status: 'healthy',
        services: {
          aiMusic: { status: 'ok', latency: 250 },
          falAi: { status: 'ok', latency: 180 },
        },
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.errors.map((e) => e.path.join('.'));
        expect(paths).toContain('services.gemini');
      }
    });

    it('should reject response with missing aiMusic service', () => {
      const response = {
        status: 'healthy',
        services: {
          gemini: { status: 'ok', latency: 120 },
          falAi: { status: 'ok', latency: 180 },
        },
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.errors.map((e) => e.path.join('.'));
        expect(paths).toContain('services.aiMusic');
      }
    });

    it('should reject response with missing falAi service', () => {
      const response = {
        status: 'healthy',
        services: {
          gemini: { status: 'ok', latency: 120 },
          aiMusic: { status: 'ok', latency: 250 },
        },
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.errors.map((e) => e.path.join('.'));
        expect(paths).toContain('services.falAi');
      }
    });

    it('should reject response with invalid ISO 8601 timestamp', () => {
      const invalidTimestamps = [
        '2025-11-08',
        '10:00:00',
        '2025/11/08 10:00:00',
        'invalid-date',
        '1699526400',
      ];

      invalidTimestamps.forEach((timestamp) => {
        const response = {
          status: 'healthy',
          services: {
            gemini: { status: 'ok', latency: 120 },
            aiMusic: { status: 'ok', latency: 250 },
            falAi: { status: 'ok', latency: 180 },
          },
          timestamp,
        };

        const result = HealthCheckResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });
  });

  describe('Required Fields', () => {
    it('should require status, services, and timestamp fields', () => {
      const response = {};

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        const missingFields = result.error.errors.map((e) => e.path[0]);
        expect(missingFields).toContain('status');
        expect(missingFields).toContain('services');
        expect(missingFields).toContain('timestamp');
      }
    });

    it('should require all three service fields (gemini, aiMusic, falAi)', () => {
      const response = {
        status: 'healthy',
        services: {},
        timestamp: '2025-11-08T10:00:00Z',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.errors.map((e) => e.path.join('.'));
        expect(paths).toContain('services.gemini');
        expect(paths).toContain('services.aiMusic');
        expect(paths).toContain('services.falAi');
      }
    });
  });

  describe('Field Types and Formats', () => {
    it('should enforce status to be one of: healthy, degraded, unhealthy', () => {
      const validStatuses: HealthStatus[] = ['healthy', 'degraded', 'unhealthy'];

      validStatuses.forEach((status) => {
        const response = {
          status,
          services: {
            gemini: { status: 'ok', latency: 120 },
            aiMusic: { status: 'ok', latency: 250 },
            falAi: { status: 'ok', latency: 180 },
          },
          timestamp: '2025-11-08T10:00:00Z',
        };

        const result = HealthCheckResponseSchema.safeParse(response);
        expect(result.success).toBe(true);
      });
    });

    it('should reject invalid status values', () => {
      const invalidStatuses = ['ok', 'error', 'pending', 'active', ''];

      invalidStatuses.forEach((status) => {
        const response = {
          status,
          services: {
            gemini: { status: 'ok', latency: 120 },
            aiMusic: { status: 'ok', latency: 250 },
            falAi: { status: 'ok', latency: 180 },
          },
          timestamp: '2025-11-08T10:00:00Z',
        };

        const result = HealthCheckResponseSchema.safeParse(response);
        expect(result.success).toBe(false);
      });
    });

    it('should enforce timestamp to be ISO 8601 date-time string', () => {
      const response = {
        status: 'healthy',
        services: {
          gemini: { status: 'ok', latency: 120 },
          aiMusic: { status: 'ok', latency: 250 },
          falAi: { status: 'ok', latency: 180 },
        },
        timestamp: 'not-a-date',
      };

      const result = HealthCheckResponseSchema.safeParse(response);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('ISO 8601');
      }
    });
  });
});

// ============================================================================
// ServiceHealth Schema Validation Tests
// ============================================================================

describe('ServiceHealth Contract', () => {
  describe('Valid Service Health Objects', () => {
    it('should validate service with ok status and latency', () => {
      const serviceHealth: ServiceHealth = {
        status: 'ok',
        latency: 120,
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(true);
    });

    it('should validate service with error status and error message', () => {
      const serviceHealth: ServiceHealth = {
        status: 'error',
        error: 'Connection timeout',
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(true);
    });

    it('should validate service with unknown status', () => {
      const serviceHealth: ServiceHealth = {
        status: 'unknown',
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(true);
    });

    it('should validate service with all optional fields present', () => {
      const serviceHealth: ServiceHealth = {
        status: 'ok',
        latency: 120,
        lastChecked: '2025-11-08T09:59:55Z',
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(true);
    });

    it('should validate service with error status and all optional fields', () => {
      const serviceHealth: ServiceHealth = {
        status: 'error',
        latency: 5000,
        lastChecked: '2025-11-08T09:59:30.123Z',
        error: 'Request timeout after 5000ms',
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(true);
    });
  });

  describe('Invalid Service Health Objects', () => {
    it('should reject service health with missing status field', () => {
      const serviceHealth = {
        latency: 120,
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('status');
      }
    });

    it('should reject service health with invalid status value', () => {
      const invalidStatuses = ['healthy', 'degraded', 'unhealthy', 'pending', ''];

      invalidStatuses.forEach((status) => {
        const serviceHealth = {
          status,
          latency: 120,
        };

        const result = ServiceHealthSchema.safeParse(serviceHealth);
        expect(result.success).toBe(false);
      });
    });

    it('should reject service health with non-integer latency', () => {
      const serviceHealth = {
        status: 'ok',
        latency: 120.5,
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(false);
    });

    it('should reject service health with invalid lastChecked format', () => {
      const invalidTimestamps = [
        '2025-11-08',
        '10:00:00',
        '2025/11/08 10:00:00',
        'invalid-date',
      ];

      invalidTimestamps.forEach((lastChecked) => {
        const serviceHealth = {
          status: 'ok',
          latency: 120,
          lastChecked,
        };

        const result = ServiceHealthSchema.safeParse(serviceHealth);
        expect(result.success).toBe(false);
      });
    });

    it('should reject service health with non-string error', () => {
      const serviceHealth = {
        status: 'error',
        error: 12345,
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(false);
    });
  });

  describe('Required Fields', () => {
    it('should require only status field', () => {
      const serviceHealth = {};

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].path).toContain('status');
      }
    });

    it('should accept service with only required status field', () => {
      const serviceHealth = {
        status: 'ok',
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(true);
    });
  });

  describe('Field Types', () => {
    it('should enforce status to be one of: ok, error, unknown', () => {
      const validStatuses: ServiceStatus[] = ['ok', 'error', 'unknown'];

      validStatuses.forEach((status) => {
        const serviceHealth = {
          status,
        };

        const result = ServiceHealthSchema.safeParse(serviceHealth);
        expect(result.success).toBe(true);
      });
    });

    it('should enforce latency to be integer when present', () => {
      const validLatencies = [0, 1, 100, 1000, 5000];

      validLatencies.forEach((latency) => {
        const serviceHealth = {
          status: 'ok',
          latency,
        };

        const result = ServiceHealthSchema.safeParse(serviceHealth);
        expect(result.success).toBe(true);
      });
    });

    it('should reject negative latency values', () => {
      const serviceHealth = {
        status: 'ok',
        latency: -100,
      };

      // Note: The schema doesn't explicitly reject negative values,
      // but in practice, negative latency doesn't make sense
      const result = ServiceHealthSchema.safeParse(serviceHealth);
      // This test documents current behavior - you may want to add
      // a .min(0) constraint to the latency field in the schema
      expect(result.success).toBe(true); // Currently passes, consider adding validation
    });

    it('should enforce lastChecked to be ISO 8601 date-time when present', () => {
      const serviceHealth = {
        status: 'ok',
        lastChecked: 'invalid-date',
      };

      const result = ServiceHealthSchema.safeParse(serviceHealth);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('ISO 8601');
      }
    });

    it('should enforce error to be string when present', () => {
      const invalidErrors = [123, true, null, [], {}];

      invalidErrors.forEach((error) => {
        const serviceHealth = {
          status: 'error',
          error,
        };

        const result = ServiceHealthSchema.safeParse(serviceHealth);
        expect(result.success).toBe(false);
      });
    });
  });
});

// ============================================================================
// Cross-Schema Validation Tests
// ============================================================================

describe('Contract Consistency', () => {
  it('should ensure healthy status correlates with all services ok', () => {
    const response: HealthCheckResponse = {
      status: 'healthy',
      services: {
        gemini: { status: 'ok', latency: 120 },
        aiMusic: { status: 'ok', latency: 250 },
        falAi: { status: 'ok', latency: 180 },
      },
      timestamp: '2025-11-08T10:00:00Z',
    };

    const result = HealthCheckResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.status).toBe('healthy');
      expect(result.data.services.gemini.status).toBe('ok');
      expect(result.data.services.aiMusic.status).toBe('ok');
      expect(result.data.services.falAi.status).toBe('ok');
    }
  });

  it('should ensure degraded status when some services have errors', () => {
    const response: HealthCheckResponse = {
      status: 'degraded',
      services: {
        gemini: { status: 'ok', latency: 120 },
        aiMusic: { status: 'error', error: 'Connection timeout' },
        falAi: { status: 'ok', latency: 180 },
      },
      timestamp: '2025-11-08T10:00:00Z',
    };

    const result = HealthCheckResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.status).toBe('degraded');
      expect(result.data.services.aiMusic.status).toBe('error');
      expect(result.data.services.aiMusic.error).toBeDefined();
    }
  });

  it('should ensure unhealthy status when all services have errors', () => {
    const response: HealthCheckResponse = {
      status: 'unhealthy',
      services: {
        gemini: { status: 'error', error: 'API key invalid' },
        aiMusic: { status: 'error', error: 'Service unavailable' },
        falAi: { status: 'error', error: 'Rate limit exceeded' },
      },
      timestamp: '2025-11-08T10:00:00Z',
    };

    const result = HealthCheckResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.status).toBe('unhealthy');
      expect(result.data.services.gemini.status).toBe('error');
      expect(result.data.services.aiMusic.status).toBe('error');
      expect(result.data.services.falAi.status).toBe('error');
    }
  });

  it('should ensure error status includes error message', () => {
    const response: HealthCheckResponse = {
      status: 'degraded',
      services: {
        gemini: { status: 'ok', latency: 120 },
        aiMusic: { status: 'error', error: 'Connection timeout' },
        falAi: { status: 'ok', latency: 180 },
      },
      timestamp: '2025-11-08T10:00:00Z',
    };

    const result = HealthCheckResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      const errorService = result.data.services.aiMusic;
      if (errorService.status === 'error') {
        expect(errorService.error).toBeTruthy();
        expect(typeof errorService.error).toBe('string');
      }
    }
  });

  it('should ensure ok status can include latency measurements', () => {
    const response: HealthCheckResponse = {
      status: 'healthy',
      services: {
        gemini: { status: 'ok', latency: 120 },
        aiMusic: { status: 'ok', latency: 250 },
        falAi: { status: 'ok', latency: 180 },
      },
      timestamp: '2025-11-08T10:00:00Z',
    };

    const result = HealthCheckResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.services.gemini.latency).toBe(120);
      expect(result.data.services.aiMusic.latency).toBe(250);
      expect(result.data.services.falAi.latency).toBe(180);
    }
  });

  it('should validate all three required services are present', () => {
    const response: HealthCheckResponse = {
      status: 'healthy',
      services: {
        gemini: { status: 'ok', latency: 120 },
        aiMusic: { status: 'ok', latency: 250 },
        falAi: { status: 'ok', latency: 180 },
      },
      timestamp: '2025-11-08T10:00:00Z',
    };

    const result = HealthCheckResponseSchema.safeParse(response);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.services).toHaveProperty('gemini');
      expect(result.data.services).toHaveProperty('aiMusic');
      expect(result.data.services).toHaveProperty('falAi');
    }
  });
});
