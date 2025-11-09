/**
 * Generate Video Status Endpoint
 *
 * GET endpoint for polling video generation job status.
 * Returns current status, progress, and result when completed.
 *
 * @endpoint GET /api/generate-video/status/:jobId
 * @version 1.0.0
 */

import type { Handler, HandlerEvent } from '@netlify/functions';
import { getJob, jobToResponse } from './shared/storage/job-store.js';
import {
  extractJobId,
  formatSuccessResponse,
  formatErrorResponse,
  errorResponse,
  CORS_PREFLIGHT_HEADERS,
} from './shared/utils.js';
import { Logger } from './shared/logger.js';
import { withRateLimit } from './shared/rate-limiter.js';

// ============================================================================
// Constants
// ============================================================================

const STATUS_PATH_PATTERN = '/.netlify/functions/generate-video-status';

// ============================================================================
// Main Handler
// ============================================================================

/**
 * Netlify Function handler for video generation job status
 *
 * Retrieves the current status of a video generation job from storage.
 * Returns job status, progress, and result when completed.
 *
 * @param event - Netlify function event
 * @returns HTTP response with job status or error
 */
const videoStatusHandler: Handler = async (
  event: HandlerEvent
) => {
  // Initialize logger
  const logger = new Logger(event, '/api/generate-video/status');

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
  logger.logRequest({
    path: event.path,
  });

  // Only allow GET method
  if (event.httpMethod !== 'GET') {
    logger.logWarning('Invalid HTTP method', {
      attemptedMethod: event.httpMethod,
      allowedMethods: ['GET', 'OPTIONS']
    });
    const response = formatErrorResponse(
      'INVALID_PARAMETERS',
      errorResponse(
        'INVALID_PARAMETERS',
        `Method ${event.httpMethod} not allowed. Use GET.`,
        { allowedMethods: ['GET', 'OPTIONS'] },
        false
      )
    );
    logger.logResponse(response.statusCode);
    return response;
  }

  try {
    // Extract and validate job ID from URL path
    const jobId = extractJobId(event.path, STATUS_PATH_PATTERN);

    if (!jobId) {
      logger.logWarning('Invalid job ID format', {
        providedPath: event.path
      });
      const response = formatErrorResponse(
        'INVALID_PARAMETERS',
        errorResponse(
          'INVALID_PARAMETERS',
          'Invalid job ID format. Expected UUID v4.',
          { providedPath: event.path },
          false
        )
      );
      logger.logResponse(response.statusCode);
      return response;
    }

    logger.logInfo('Retrieving job status', { jobId });

    // Retrieve job from storage
    const job = await getJob(jobId);

    // Return JOB_NOT_FOUND if job doesn't exist
    if (!job) {
      logger.logWarning('Job not found', { jobId });
      const response = formatErrorResponse(
        'JOB_NOT_FOUND',
        errorResponse(
          'JOB_NOT_FOUND',
          `No job found with ID: ${jobId}`,
          { jobId },
          false
        )
      );
      logger.logResponse(response.statusCode);
      return response;
    }

    logger.logInfo('Job retrieved from storage', {
      jobId,
      status: job.status,
      progress: job.progress
    });

    // Return job status from storage (whether in terminal state or still processing)
    // The job status is updated by the fal.ai API client during generation
    logger.logInfo('Returning job status', {
      jobId: job.jobId,
      status: job.status,
      progress: job.progress
    });
    const response = formatSuccessResponse(jobToResponse(job));
    logger.logResponse(response.statusCode, {
      jobId: job.jobId,
      status: job.status
    });
    return response;
  } catch (error: any) {
    // Handle storage errors
    if (error.message?.includes('Storage error')) {
      logger.logError(error, {
        errorType: 'STORAGE_ERROR'
      });
      const response = formatErrorResponse(
        'STORAGE_ERROR',
        errorResponse(
          'STORAGE_ERROR',
          'Failed to retrieve job status from storage',
          {
            error: error instanceof Error ? error.message : String(error),
          },
          true // Storage errors are retryable
        )
      );
      logger.logResponse(response.statusCode);
      return response;
    }

    // Handle unexpected errors
    logger.logError(error, {
      errorType: 'UNEXPECTED_ERROR',
      unexpected: true
    });
    const response = formatErrorResponse(
      'INTERNAL_ERROR',
      errorResponse(
        'INTERNAL_ERROR',
        'An unexpected error occurred while fetching job status',
        {
          error: error instanceof Error ? error.message : String(error),
        },
        false
      )
    );
    logger.logResponse(response.statusCode, { errorType: 'INTERNAL_ERROR' });
    return response;
  }
};

/**
 * Export handler with rate limiting applied (10 requests per minute)
 */
export const handler = withRateLimit(videoStatusHandler);
