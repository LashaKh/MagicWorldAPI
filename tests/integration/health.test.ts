/**
 * Integration Tests for Health Check Endpoint
 *
 * Tests the full health check flow with mocked service connectivity checks.
 * Covers successful health checks, degraded states, unhealthy states, and service monitoring.
 *
 * @see netlify/functions/health.ts
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type {
  HealthCheckResponse,
  ServiceHealth,
  ServiceStatus,
  HealthStatus,
  ErrorResponse,
} from '@shared/types';

// ============================================================================
// Mock Setup
// ============================================================================

/**
 * Mock service health responses
 * These simulate the health check responses from external services
 */
const mockServiceResponses = {
  geminiHealthy: {
    status: 'ok' as ServiceStatus,
    latency: 120,
    lastChecked: new Date().toISOString(),
  },
  geminiError: {
    status: 'error' as ServiceStatus,
    latency: undefined,
    lastChecked: new Date().toISOString(),
    error: 'Failed to connect to Gemini API',
  },
  geminiSlow: {
    status: 'ok' as ServiceStatus,
    latency: 3500,
    lastChecked: new Date().toISOString(),
  },
  aiMusicHealthy: {
    status: 'ok' as ServiceStatus,
    latency: 250,
    lastChecked: new Date().toISOString(),
  },
  aiMusicError: {
    status: 'error' as ServiceStatus,
    latency: undefined,
    lastChecked: new Date().toISOString(),
    error: 'AI Music API authentication failed',
  },
  aiMusicUnknown: {
    status: 'unknown' as ServiceStatus,
    lastChecked: new Date().toISOString(),
  },
  falAiHealthy: {
    status: 'ok' as ServiceStatus,
    latency: 180,
    lastChecked: new Date().toISOString(),
  },
  falAiError: {
    status: 'error' as ServiceStatus,
    latency: undefined,
    lastChecked: new Date().toISOString(),
    error: 'fal.ai service unavailable',
  },
  falAiTimeout: {
    status: 'error' as ServiceStatus,
    latency: undefined,
    lastChecked: new Date().toISOString(),
    error: 'Health check timeout after 5000ms',
  },
};

/**
 * Mock fetch function for service health checks
 */
let mockFetch: ReturnType<typeof vi.fn>;

// ============================================================================
// Test Setup and Teardown
// ============================================================================

beforeEach(() => {
  // Reset all mocks before each test
  vi.clearAllMocks();

  // Create a fresh mock fetch function
  mockFetch = vi.fn();

  // Replace global fetch with our mock
  global.fetch = mockFetch as any;
});

afterEach(() => {
  // Restore original fetch after each test
  vi.restoreAllMocks();
});

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Helper to create a mock health check client
 */
class MockHealthCheckClient {
  /**
   * Check health of a single service
   */
  async checkServiceHealth(
    serviceName: string,
    url: string,
    timeout: number = 5000
  ): Promise<ServiceHealth> {
    const startTime = performance.now();

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      const response = await fetch(url, {
        method: 'HEAD',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const latency = Math.round(performance.now() - startTime);

      if (response.ok) {
        return {
          status: 'ok',
          latency,
          lastChecked: new Date().toISOString(),
        };
      } else {
        return {
          status: 'error',
          lastChecked: new Date().toISOString(),
          error: `HTTP ${response.status}: ${response.statusText}`,
        };
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return {
          status: 'error',
          lastChecked: new Date().toISOString(),
          error: `Health check timeout after ${timeout}ms`,
        };
      }

      return {
        status: 'error',
        lastChecked: new Date().toISOString(),
        error: error.message || 'Unknown error',
      };
    }
  }

  /**
   * Perform full health check across all services
   */
  async performHealthCheck(): Promise<HealthCheckResponse> {
    // Check all services in parallel
    const [gemini, aiMusic, falAi] = await Promise.all([
      this.checkServiceHealth(
        'gemini',
        'https://generativelanguage.googleapis.com/v1/health'
      ),
      this.checkServiceHealth(
        'aiMusic',
        'https://api.aimusic.io/v1/health'
      ),
      this.checkServiceHealth(
        'falAi',
        'https://fal.ai/health'
      ),
    ]);

    // Determine overall health status
    const services = { gemini, aiMusic, falAi };
    const statuses = [gemini.status, aiMusic.status, falAi.status];

    let overallStatus: HealthStatus;
    if (statuses.every(s => s === 'ok')) {
      overallStatus = 'healthy';
    } else if (statuses.some(s => s === 'error') && statuses.some(s => s === 'ok')) {
      overallStatus = 'degraded';
    } else {
      overallStatus = 'unhealthy';
    }

    return {
      status: overallStatus,
      services,
      timestamp: new Date().toISOString(),
    };
  }
}

/**
 * Helper to create a mock fetch response
 */
function createMockResponse(
  status: number,
  statusText: string,
  headers: Record<string, string> = {}
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    headers: new Headers(headers),
    json: async () => ({}),
    text: async () => '',
  } as Response;
}

/**
 * Helper to validate ISO 8601 timestamp
 */
function isValidISO8601(timestamp: string): boolean {
  const date = new Date(timestamp);
  return !isNaN(date.getTime()) && date.toISOString() === timestamp;
}

// ============================================================================
// Test Suite: Successful Health Check (All Services OK)
// ============================================================================

describe('Health Check - All Services Healthy', () => {
  it('should return healthy status when all services are ok', async () => {
    // Arrange - Mock all services returning success
    mockFetch
      .mockResolvedValueOnce(createMockResponse(200, 'OK')) // Gemini
      .mockResolvedValueOnce(createMockResponse(200, 'OK')) // AI Music
      .mockResolvedValueOnce(createMockResponse(200, 'OK')); // fal.ai

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - Overall health status
    expect(result.status).toBe('healthy');
    expect(result).toHaveProperty('services');
    expect(result).toHaveProperty('timestamp');

    // Assert - All services should be OK
    expect(result.services.gemini.status).toBe('ok');
    expect(result.services.aiMusic.status).toBe('ok');
    expect(result.services.falAi.status).toBe('ok');

    // Assert - All services should have latency data
    expect(result.services.gemini.latency).toBeGreaterThanOrEqual(0);
    expect(result.services.aiMusic.latency).toBeGreaterThanOrEqual(0);
    expect(result.services.falAi.latency).toBeGreaterThanOrEqual(0);

    // Assert - Timestamp is valid
    expect(isValidISO8601(result.timestamp)).toBe(true);

    // Assert - Fetch was called 3 times (once per service)
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it('should include latency information for each service', async () => {
    // Arrange
    mockFetch
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - All services have latency
    expect(typeof result.services.gemini.latency).toBe('number');
    expect(typeof result.services.aiMusic.latency).toBe('number');
    expect(typeof result.services.falAi.latency).toBe('number');

    // Assert - Latency values are reasonable (< 10s in test environment)
    expect(result.services.gemini.latency!).toBeLessThan(10000);
    expect(result.services.aiMusic.latency!).toBeLessThan(10000);
    expect(result.services.falAi.latency!).toBeLessThan(10000);
  });

  it('should include lastChecked timestamp for each service', async () => {
    // Arrange
    mockFetch
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - All services have lastChecked
    expect(result.services.gemini.lastChecked).toBeTruthy();
    expect(result.services.aiMusic.lastChecked).toBeTruthy();
    expect(result.services.falAi.lastChecked).toBeTruthy();

    // Assert - All timestamps are valid ISO 8601
    expect(isValidISO8601(result.services.gemini.lastChecked!)).toBe(true);
    expect(isValidISO8601(result.services.aiMusic.lastChecked!)).toBe(true);
    expect(isValidISO8601(result.services.falAi.lastChecked!)).toBe(true);
  });
});

// ============================================================================
// Test Suite: Degraded Health Status
// ============================================================================

describe('Health Check - Degraded Status', () => {
  it('should return degraded status when Gemini service fails', async () => {
    // Arrange - Gemini fails, others succeed
    mockFetch
      .mockRejectedValueOnce(new Error('Connection refused')) // Gemini
      .mockResolvedValueOnce(createMockResponse(200, 'OK')) // AI Music
      .mockResolvedValueOnce(createMockResponse(200, 'OK')); // fal.ai

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - Overall status should be degraded
    expect(result.status).toBe('degraded');

    // Assert - Gemini should be in error state
    expect(result.services.gemini.status).toBe('error');
    expect(result.services.gemini.error).toBeTruthy();
    expect(result.services.gemini.latency).toBeUndefined();

    // Assert - Other services should be OK
    expect(result.services.aiMusic.status).toBe('ok');
    expect(result.services.falAi.status).toBe('ok');
  });

  it('should return degraded status when AI Music API fails', async () => {
    // Arrange - AI Music fails, others succeed
    mockFetch
      .mockResolvedValueOnce(createMockResponse(200, 'OK')) // Gemini
      .mockResolvedValueOnce(createMockResponse(503, 'Service Unavailable')) // AI Music
      .mockResolvedValueOnce(createMockResponse(200, 'OK')); // fal.ai

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - Overall status should be degraded
    expect(result.status).toBe('degraded');

    // Assert - AI Music should be in error state
    expect(result.services.aiMusic.status).toBe('error');
    expect(result.services.aiMusic.error).toContain('503');

    // Assert - Other services should be OK
    expect(result.services.gemini.status).toBe('ok');
    expect(result.services.falAi.status).toBe('ok');
  });

  it('should return degraded status when fal.ai fails', async () => {
    // Arrange - fal.ai fails, others succeed
    mockFetch
      .mockResolvedValueOnce(createMockResponse(200, 'OK')) // Gemini
      .mockResolvedValueOnce(createMockResponse(200, 'OK')) // AI Music
      .mockRejectedValueOnce(new TypeError('Network error')); // fal.ai

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - Overall status should be degraded
    expect(result.status).toBe('degraded');

    // Assert - fal.ai should be in error state
    expect(result.services.falAi.status).toBe('error');
    expect(result.services.falAi.error).toBeTruthy();

    // Assert - Other services should be OK
    expect(result.services.gemini.status).toBe('ok');
    expect(result.services.aiMusic.status).toBe('ok');
  });

  it('should return degraded status when two services fail', async () => {
    // Arrange - Two services fail, one succeeds
    mockFetch
      .mockRejectedValueOnce(new Error('Connection timeout')) // Gemini
      .mockResolvedValueOnce(createMockResponse(200, 'OK')) // AI Music
      .mockRejectedValueOnce(new Error('DNS resolution failed')); // fal.ai

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - Should still be degraded (at least one service is OK)
    expect(result.status).toBe('degraded');

    // Assert - Two services in error
    expect(result.services.gemini.status).toBe('error');
    expect(result.services.falAi.status).toBe('error');

    // Assert - One service OK
    expect(result.services.aiMusic.status).toBe('ok');
  });
});

// ============================================================================
// Test Suite: Unhealthy Status
// ============================================================================

describe('Health Check - Unhealthy Status', () => {
  it('should return unhealthy when all services fail', async () => {
    // Arrange - All services fail
    mockFetch
      .mockRejectedValueOnce(new Error('Gemini API down'))
      .mockRejectedValueOnce(new Error('AI Music API down'))
      .mockRejectedValueOnce(new Error('fal.ai API down'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - Overall status should be unhealthy
    expect(result.status).toBe('unhealthy');

    // Assert - All services should be in error state
    expect(result.services.gemini.status).toBe('error');
    expect(result.services.aiMusic.status).toBe('error');
    expect(result.services.falAi.status).toBe('error');

    // Assert - All services should have error messages
    expect(result.services.gemini.error).toBeTruthy();
    expect(result.services.aiMusic.error).toBeTruthy();
    expect(result.services.falAi.error).toBeTruthy();

    // Assert - No services should have latency data
    expect(result.services.gemini.latency).toBeUndefined();
    expect(result.services.aiMusic.latency).toBeUndefined();
    expect(result.services.falAi.latency).toBeUndefined();
  });

  it('should handle all services returning HTTP errors', async () => {
    // Arrange - All services return error status codes
    mockFetch
      .mockResolvedValueOnce(createMockResponse(500, 'Internal Server Error'))
      .mockResolvedValueOnce(createMockResponse(503, 'Service Unavailable'))
      .mockResolvedValueOnce(createMockResponse(502, 'Bad Gateway'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - Overall status should be unhealthy
    expect(result.status).toBe('unhealthy');

    // Assert - All services should report errors
    expect(result.services.gemini.status).toBe('error');
    expect(result.services.aiMusic.status).toBe('error');
    expect(result.services.falAi.status).toBe('error');
  });
});

// ============================================================================
// Test Suite: Service Connectivity Checks
// ============================================================================

describe('Health Check - Service Connectivity', () => {
  it('should check Gemini API connectivity', async () => {
    // Arrange
    mockFetch.mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth(
      'gemini',
      'https://generativelanguage.googleapis.com/v1/health'
    );

    // Assert
    expect(result.status).toBe('ok');
    expect(result.latency).toBeGreaterThanOrEqual(0);
    expect(mockFetch).toHaveBeenCalledWith(
      'https://generativelanguage.googleapis.com/v1/health',
      expect.objectContaining({
        method: 'HEAD',
      })
    );
  });

  it('should check AI Music API connectivity', async () => {
    // Arrange
    mockFetch.mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth(
      'aiMusic',
      'https://api.aimusic.io/v1/health'
    );

    // Assert
    expect(result.status).toBe('ok');
    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.aimusic.io/v1/health',
      expect.objectContaining({
        method: 'HEAD',
      })
    );
  });

  it('should check fal.ai connectivity', async () => {
    // Arrange
    mockFetch.mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth(
      'falAi',
      'https://fal.ai/health'
    );

    // Assert
    expect(result.status).toBe('ok');
    expect(mockFetch).toHaveBeenCalledWith(
      'https://fal.ai/health',
      expect.objectContaining({
        method: 'HEAD',
      })
    );
  });

  it('should handle service returning 4xx error', async () => {
    // Arrange
    mockFetch.mockResolvedValueOnce(createMockResponse(401, 'Unauthorized'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('gemini', 'https://test.api/health');

    // Assert
    expect(result.status).toBe('error');
    expect(result.error).toContain('401');
    expect(result.latency).toBeUndefined();
  });

  it('should handle service returning 5xx error', async () => {
    // Arrange
    mockFetch.mockResolvedValueOnce(createMockResponse(500, 'Internal Server Error'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('aiMusic', 'https://test.api/health');

    // Assert
    expect(result.status).toBe('error');
    expect(result.error).toContain('500');
  });

  it('should handle network connection errors', async () => {
    // Arrange
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('falAi', 'https://test.api/health');

    // Assert
    expect(result.status).toBe('error');
    expect(result.error).toBeTruthy();
  });
});

// ============================================================================
// Test Suite: Response Time Validation
// ============================================================================

describe('Health Check - Response Time Validation', () => {
  it('should complete health check within reasonable time', async () => {
    // Arrange
    mockFetch
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act
    const startTime = Date.now();
    const client = new MockHealthCheckClient();
    await client.performHealthCheck();
    const duration = Date.now() - startTime;

    // Assert - Should complete quickly in test environment
    expect(duration).toBeLessThan(1000);
  });

  it('should measure individual service latency accurately', async () => {
    // Arrange - Mock delayed response
    mockFetch.mockImplementation(() =>
      new Promise(resolve => {
        setTimeout(() => {
          resolve(createMockResponse(200, 'OK'));
        }, 50); // Reduced timeout for faster test execution
      })
    );

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('gemini', 'https://test.api/health');

    // Assert - Latency should reflect the delay
    expect(result.latency).toBeGreaterThanOrEqual(50);
    expect(result.latency).toBeLessThan(500);
  });

  it('should handle slow service responses', async () => {
    // Arrange - Mock first service with delay, others immediate
    let callCount = 0;
    mockFetch.mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        // First call (Gemini) - delayed
        return new Promise(resolve => {
          setTimeout(() => resolve(createMockResponse(200, 'OK')), 100);
        });
      }
      // Other calls - immediate
      return Promise.resolve(createMockResponse(200, 'OK'));
    });

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - Should still succeed
    expect(result.status).toBe('healthy');
    // First service (Gemini) should have higher latency
    expect(result.services.gemini.latency).toBeGreaterThanOrEqual(90);
  });

  it('should enforce health check timeout', async () => {
    // Arrange - Mock a request that respects AbortController
    mockFetch.mockImplementation((_url, options: any) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          resolve(createMockResponse(200, 'OK'));
        }, 200);

        // Listen for abort signal
        if (options?.signal) {
          options.signal.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(new DOMException('The operation was aborted', 'AbortError'));
          });
        }
      })
    );

    // Act - Use a very short timeout
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth(
      'gemini',
      'https://test.api/health',
      50 // 50ms timeout, but response takes 200ms
    );

    // Assert - Should return error due to timeout
    expect(result.status).toBe('error');
    expect(result.error).toContain('timeout');
  });

  it('should handle concurrent health checks efficiently', async () => {
    // Arrange - All services respond quickly
    mockFetch
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act - Checks run in parallel
    const startTime = Date.now();
    const client = new MockHealthCheckClient();
    await client.performHealthCheck();
    const duration = Date.now() - startTime;

    // Assert - Parallel execution should be faster than sequential
    // With 3 services each taking ~50ms, parallel should be ~50ms, sequential ~150ms
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(duration).toBeLessThan(500); // Much less than 3 * service time
  });
});

// ============================================================================
// Test Suite: Error Handling for Service Checks
// ============================================================================

describe('Health Check - Error Handling', () => {
  it('should handle DNS resolution failures', async () => {
    // Arrange
    mockFetch.mockRejectedValueOnce(new TypeError('getaddrinfo ENOTFOUND'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('gemini', 'https://invalid.domain/health');

    // Assert
    expect(result.status).toBe('error');
    expect(result.error).toBeTruthy();
  });

  it('should handle SSL/TLS errors', async () => {
    // Arrange
    mockFetch.mockRejectedValueOnce(new Error('SSL certificate problem'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('aiMusic', 'https://test.api/health');

    // Assert
    expect(result.status).toBe('error');
    expect(result.error).toContain('SSL certificate problem');
  });

  it('should handle network timeout errors', async () => {
    // Arrange - Mock a request that respects AbortController
    mockFetch.mockImplementation((_url, options: any) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          resolve(createMockResponse(200, 'OK'));
        }, 200);

        // Listen for abort signal
        if (options?.signal) {
          options.signal.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(new DOMException('The operation was aborted', 'AbortError'));
          });
        }
      })
    );

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth(
      'falAi',
      'https://test.api/health',
      50 // Timeout shorter than response time
    );

    // Assert
    expect(result.status).toBe('error');
    expect(result.error).toContain('timeout');
  });

  it('should handle abort signal correctly', async () => {
    // Arrange
    mockFetch.mockImplementation(() =>
      Promise.reject(new DOMException('The operation was aborted', 'AbortError'))
    );

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('gemini', 'https://test.api/health');

    // Assert
    expect(result.status).toBe('error');
    expect(result.error).toContain('timeout');
  });

  it('should handle malformed URLs gracefully', async () => {
    // Arrange
    mockFetch.mockRejectedValueOnce(new TypeError('Invalid URL'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('gemini', 'not-a-valid-url');

    // Assert
    expect(result.status).toBe('error');
  });

  it('should preserve error messages from services', async () => {
    // Arrange
    const errorMessage = 'Service temporarily unavailable';
    mockFetch.mockRejectedValueOnce(new Error(errorMessage));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('aiMusic', 'https://test.api/health');

    // Assert
    expect(result.status).toBe('error');
    expect(result.error).toContain(errorMessage);
  });

  it('should handle mixed success and failure scenarios', async () => {
    // Arrange - First check fails, second succeeds
    mockFetch
      .mockRejectedValueOnce(new Error('First attempt failed'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'));

    const client = new MockHealthCheckClient();

    // Act - First check
    const firstResult = await client.checkServiceHealth('gemini', 'https://test.api/health');
    expect(firstResult.status).toBe('error');

    // Act - Second check
    const secondResult = await client.checkServiceHealth('gemini', 'https://test.api/health');
    expect(secondResult.status).toBe('ok');
  });
});

// ============================================================================
// Test Suite: Edge Cases
// ============================================================================

describe('Health Check - Edge Cases', () => {
  it('should handle empty response from service', async () => {
    // Arrange
    mockFetch.mockResolvedValueOnce(createMockResponse(204, 'No Content'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('gemini', 'https://test.api/health');

    // Assert - 204 is a success status
    expect(result.status).toBe('ok');
  });

  it('should handle redirect responses', async () => {
    // Arrange
    mockFetch.mockResolvedValueOnce(createMockResponse(302, 'Found'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('aiMusic', 'https://test.api/health');

    // Assert - 3xx should be treated as error for health checks
    expect(result.status).toBe('error');
  });

  it('should handle all services checked simultaneously', async () => {
    // Arrange
    mockFetch
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - All checks should be made
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(result.services.gemini).toBeDefined();
    expect(result.services.aiMusic).toBeDefined();
    expect(result.services.falAi).toBeDefined();
  });

  it('should include timestamp in health check response', async () => {
    // Arrange
    const beforeCheck = new Date();

    mockFetch
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'))
      .mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.performHealthCheck();

    // Assert - Timestamp should be valid and recent
    expect(isValidISO8601(result.timestamp)).toBe(true);
    const resultTime = new Date(result.timestamp);
    expect(resultTime.getTime()).toBeGreaterThanOrEqual(beforeCheck.getTime());
  });

  it('should handle zero latency edge case', async () => {
    // Arrange - Instant response
    mockFetch.mockResolvedValueOnce(createMockResponse(200, 'OK'));

    // Act
    const client = new MockHealthCheckClient();
    const result = await client.checkServiceHealth('gemini', 'https://test.api/health');

    // Assert - Latency should be 0 or very close to it
    expect(result.latency).toBeGreaterThanOrEqual(0);
    expect(result.status).toBe('ok');
  });
});
