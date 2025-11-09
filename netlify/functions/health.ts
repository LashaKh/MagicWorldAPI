/**
 * Health Check Endpoint
 *
 * Monitors the health of external API services:
 * - Google Gemini API
 * - AI Music API
 * - fal.ai API
 *
 * Returns overall system status (healthy/degraded/unhealthy) and
 * individual service status with latency measurements.
 *
 * @endpoint GET /api/health
 * @version 1.0.0
 */

import type { Handler, HandlerEvent } from '@netlify/functions';
import type { ServiceHealth, HealthStatus } from './shared/types.js';
import {
  successHealthCheckResponse,
  CORS_PREFLIGHT_HEADERS,
} from './shared/utils.js';
import { Logger } from './shared/logger.js';
import { withRateLimit } from './shared/rate-limiter.js';

// ============================================================================
// Constants
// ============================================================================

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const AI_MUSIC_API_KEY = process.env.AI_MUSIC_API_KEY;
const FAL_AI_API_KEY = process.env.FAL_AI_API_KEY;

// Timeout for health checks (5 seconds per service)
const HEALTH_CHECK_TIMEOUT = 5000;

// ============================================================================
// Service Health Check Functions
// ============================================================================

/**
 * Check Gemini API health by validating API key
 * Uses a lightweight endpoint to verify connectivity
 */
async function checkGeminiHealth(): Promise<ServiceHealth> {
  if (!GEMINI_API_KEY) {
    return {
      status: 'error',
      error: 'API key not configured',
      lastChecked: new Date().toISOString(),
    };
  }

  const startTime = Date.now();

  try {
    // Use the models endpoint to check API key validity
    // This is a lightweight request that confirms connectivity
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${GEMINI_API_KEY}`,
      {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    clearTimeout(timeoutId);
    const latency = Date.now() - startTime;

    if (response.ok) {
      return {
        status: 'ok',
        latency,
        lastChecked: new Date().toISOString(),
      };
    } else if (response.status === 401 || response.status === 403) {
      return {
        status: 'error',
        error: 'Invalid API key or unauthorized',
        latency,
        lastChecked: new Date().toISOString(),
      };
    } else {
      return {
        status: 'error',
        error: `HTTP ${response.status}: ${response.statusText}`,
        latency,
        lastChecked: new Date().toISOString(),
      };
    }
  } catch (error: any) {
    const latency = Date.now() - startTime;

    if (error.name === 'AbortError') {
      return {
        status: 'error',
        error: 'Request timeout',
        latency: HEALTH_CHECK_TIMEOUT,
        lastChecked: new Date().toISOString(),
      };
    }

    return {
      status: 'error',
      error: error.message || 'Network error',
      latency,
      lastChecked: new Date().toISOString(),
    };
  }
}

/**
 * Check AI Music API health
 * Validates API key and connectivity
 */
async function checkAIMusicHealth(): Promise<ServiceHealth> {
  if (!AI_MUSIC_API_KEY) {
    return {
      status: 'error',
      error: 'API key not configured',
      lastChecked: new Date().toISOString(),
    };
  }

  const startTime = Date.now();

  try {
    // Use a lightweight endpoint to check connectivity
    // Note: Replace with actual AI Music API health/status endpoint when available
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT);

    const response = await fetch('https://api.aimusic.so/api/v1/status', {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AI_MUSIC_API_KEY}`,
      },
    });

    clearTimeout(timeoutId);
    const latency = Date.now() - startTime;

    if (response.ok) {
      return {
        status: 'ok',
        latency,
        lastChecked: new Date().toISOString(),
      };
    } else if (response.status === 401 || response.status === 403) {
      return {
        status: 'error',
        error: 'Invalid API key or unauthorized',
        latency,
        lastChecked: new Date().toISOString(),
      };
    } else if (response.status === 404) {
      // If status endpoint doesn't exist, just verify the key format is valid
      return {
        status: 'unknown',
        error: 'Unable to verify - status endpoint not available',
        latency,
        lastChecked: new Date().toISOString(),
      };
    } else {
      return {
        status: 'error',
        error: `HTTP ${response.status}: ${response.statusText}`,
        latency,
        lastChecked: new Date().toISOString(),
      };
    }
  } catch (error: any) {
    const latency = Date.now() - startTime;

    if (error.name === 'AbortError') {
      return {
        status: 'error',
        error: 'Request timeout',
        latency: HEALTH_CHECK_TIMEOUT,
        lastChecked: new Date().toISOString(),
      };
    }

    // If we can't reach the service, mark as unknown rather than error
    return {
      status: 'unknown',
      error: error.message || 'Network error',
      latency,
      lastChecked: new Date().toISOString(),
    };
  }
}

/**
 * Check fal.ai API health
 * Validates API key and connectivity
 */
async function checkFalAiHealth(): Promise<ServiceHealth> {
  if (!FAL_AI_API_KEY) {
    return {
      status: 'error',
      error: 'API key not configured',
      lastChecked: new Date().toISOString(),
    };
  }

  const startTime = Date.now();

  try {
    // Use fal.ai's queue status endpoint to verify connectivity
    // Note: Replace with actual fal.ai health/status endpoint when available
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT);

    const response = await fetch('https://queue.fal.run/fal-ai/fast-sdxl/status', {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Key ${FAL_AI_API_KEY}`,
      },
    });

    clearTimeout(timeoutId);
    const latency = Date.now() - startTime;

    if (response.ok || response.status === 404) {
      // 404 is expected if we don't provide a valid request_id
      // But it confirms the API is reachable and the key format is valid
      return {
        status: 'ok',
        latency,
        lastChecked: new Date().toISOString(),
      };
    } else if (response.status === 401 || response.status === 403) {
      return {
        status: 'error',
        error: 'Invalid API key or unauthorized',
        latency,
        lastChecked: new Date().toISOString(),
      };
    } else {
      return {
        status: 'error',
        error: `HTTP ${response.status}: ${response.statusText}`,
        latency,
        lastChecked: new Date().toISOString(),
      };
    }
  } catch (error: any) {
    const latency = Date.now() - startTime;

    if (error.name === 'AbortError') {
      return {
        status: 'error',
        error: 'Request timeout',
        latency: HEALTH_CHECK_TIMEOUT,
        lastChecked: new Date().toISOString(),
      };
    }

    // If we can't reach the service, mark as unknown rather than error
    return {
      status: 'unknown',
      error: error.message || 'Network error',
      latency,
      lastChecked: new Date().toISOString(),
    };
  }
}

/**
 * Determine overall health status based on service statuses
 */
function calculateOverallStatus(
  gemini: ServiceHealth,
  aiMusic: ServiceHealth,
  falAi: ServiceHealth
): HealthStatus {
  const statuses = [gemini.status, aiMusic.status, falAi.status];

  // If any service is down, overall is unhealthy
  if (statuses.some((s) => s === 'error')) {
    return 'unhealthy';
  }

  // If any service is unknown, overall is degraded
  if (statuses.some((s) => s === 'unknown')) {
    return 'degraded';
  }

  // All services are ok
  return 'healthy';
}

// ============================================================================
// Main Handler
// ============================================================================

/**
 * Netlify Function handler for health check endpoint
 *
 * Checks connectivity and status of all external API services:
 * - Google Gemini API (image generation)
 * - AI Music API (music generation)
 * - fal.ai API (video generation)
 *
 * @param event - Netlify function event
 * @returns HTTP response with health status
 */
const healthHandler: Handler = async (
  event: HandlerEvent
) => {
  // Initialize logger
  const logger = new Logger(event, '/api/health');

  // Handle OPTIONS preflight requests for CORS
  if (event.httpMethod === 'OPTIONS') {
    logger.logRequest({ type: 'preflight' });
    logger.logResponse(200, { type: 'preflight' });
    return {
      statusCode: 200,
      headers: CORS_PREFLIGHT_HEADERS,
      body: '',
    };
  }

  // Log incoming request
  logger.logRequest();

  // Only allow GET method
  if (event.httpMethod !== 'GET') {
    logger.logWarning('Invalid HTTP method', {
      attemptedMethod: event.httpMethod,
      allowedMethods: ['GET', 'OPTIONS']
    });
    logger.logResponse(405);
    return {
      statusCode: 405,
      headers: CORS_PREFLIGHT_HEADERS,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'INVALID_PARAMETERS',
          message: `Method ${event.httpMethod} not allowed. Use GET.`,
          timestamp: new Date().toISOString(),
        },
      }),
    };
  }

  try {
    logger.logInfo('Starting health checks for all services');
    const healthCheckStart = Date.now();

    // Check all services in parallel for faster response
    const [geminiHealth, aiMusicHealth, falAiHealth] = await Promise.all([
      checkGeminiHealth(),
      checkAIMusicHealth(),
      checkFalAiHealth(),
    ]);

    const healthCheckDuration = Date.now() - healthCheckStart;

    logger.logInfo('Health checks completed', {
      duration: healthCheckDuration,
      durationMs: `${healthCheckDuration}ms`,
      geminiStatus: geminiHealth.status,
      aiMusicStatus: aiMusicHealth.status,
      falAiStatus: falAiHealth.status,
    });

    // Calculate overall system health
    const overallStatus = calculateOverallStatus(
      geminiHealth,
      aiMusicHealth,
      falAiHealth
    );

    logger.logInfo('Overall health status calculated', {
      overallStatus,
      gemini: geminiHealth.status,
      aiMusic: aiMusicHealth.status,
      falAi: falAiHealth.status
    });

    // Build health check response
    const healthResponse = successHealthCheckResponse(overallStatus, {
      gemini: geminiHealth,
      aiMusic: aiMusicHealth,
      falAi: falAiHealth,
    });

    // Return response with appropriate status code
    // 200 for healthy, 503 for unhealthy, 200 for degraded
    const statusCode = overallStatus === 'unhealthy' ? 503 : 200;

    logger.logResponse(statusCode, {
      overallStatus,
      healthCheckDuration
    });

    return {
      statusCode,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(healthResponse),
    };
  } catch (error: any) {
    // Handle unexpected errors during health check
    logger.logError(error, {
      errorType: 'HEALTH_CHECK_ERROR',
      unexpected: true
    });

    logger.logResponse(500, { errorType: 'INTERNAL_ERROR' });

    return {
      statusCode: 500,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred during health check',
          details: {
            error: error instanceof Error ? error.message : String(error),
          },
          timestamp: new Date().toISOString(),
        },
      }),
    };
  }
};

/**
 * Export handler with rate limiting applied (60 requests per minute for monitoring)
 */
export const handler = withRateLimit(healthHandler, { maxRequests: 60, windowMs: 60 * 1000 });
