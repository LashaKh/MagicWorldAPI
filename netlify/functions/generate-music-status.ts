/**
 * Generate Music Status Endpoint
 *
 * GET endpoint for polling music generation job status.
 * Returns current status, progress, and result when completed.
 *
 * @endpoint GET /api/generate-music/status/:jobId
 * @version 1.0.0
 */

import type { Handler, HandlerEvent } from '@netlify/functions';
import { getJob, jobToResponse, updateJob } from './shared/storage/job-store.js';
import {
  extractJobId,
  formatSuccessResponse,
  formatErrorResponse,
  errorResponse,
  CORS_PREFLIGHT_HEADERS,
} from './shared/utils.js';
import { Logger } from './shared/logger.js';
import { withRateLimit } from './shared/rate-limiter.js';
import { AIMusicClient } from './shared/clients/ai-music.js';

// ============================================================================
// Constants
// ============================================================================

const STATUS_PATH_PATTERN = '/.netlify/functions/generate-music-status';

// ============================================================================
// Main Handler
// ============================================================================

/**
 * Netlify Function handler for music generation job status
 *
 * Retrieves the current status of a music generation job from storage.
 * Returns job status, progress, and result when completed.
 *
 * @param event - Netlify function event
 * @returns HTTP response with job status or error
 */
const musicStatusHandler: Handler = async (
  event: HandlerEvent
) => {
  // Initialize logger
  const logger = new Logger(event, '/api/generate-music/status');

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

    // If job is still pending/processing, poll the AI Music API for updates
    if ((job.status === 'pending' || job.status === 'processing') && job.externalJobId) {
      logger.logInfo('Job still processing, checking AI Music API', {
        jobId,
        externalJobId: job.externalJobId
      });

      try {
        const AI_MUSIC_API_KEY = process.env.AI_MUSIC_API_KEY;
        if (AI_MUSIC_API_KEY) {
          const aiMusicClient = new AIMusicClient({
            apiKey: AI_MUSIC_API_KEY,
            timeoutMs: 10000,
          });

          const apiStatus = await aiMusicClient.getJobStatus(job.externalJobId);
          logger.logInfo('AI Music API status retrieved', {
            jobId,
            externalJobId: job.externalJobId,
            apiStatus: apiStatus.status,
            apiProgress: apiStatus.progress
          });

          // Update job in storage with API status
          if (apiStatus.status === 'completed' && apiStatus.url) {
            await updateJob(jobId, {
              status: 'completed',
              progress: 100,
              result: {
                url: apiStatus.url,
                duration: apiStatus.duration,
                format: apiStatus.format || 'mp3',
              },
            });
            logger.logInfo('Job updated to completed', { jobId, url: apiStatus.url });
          } else if (apiStatus.status === 'failed') {
            await updateJob(jobId, {
              status: 'failed',
              progress: apiStatus.progress || 0,
              error: {
                code: 'API_ERROR',
                message: apiStatus.error || 'Music generation failed',
                timestamp: new Date().toISOString(),
                retryable: false,
              },
            });
            logger.logInfo('Job updated to failed', { jobId });
          } else {
            // Still processing, update progress
            await updateJob(jobId, {
              status: 'processing',
              progress: apiStatus.progress || job.progress,
            });
            logger.logInfo('Job progress updated', { jobId, progress: apiStatus.progress });
          }

          // Re-fetch updated job
          const updatedJob = await getJob(jobId);
          if (updatedJob) {
            const response = formatSuccessResponse(jobToResponse(updatedJob));
            logger.logResponse(response.statusCode, {
              jobId: updatedJob.jobId,
              status: updatedJob.status
            });
            return response;
          }
        }
      } catch (apiError) {
        logger.logError(apiError as Error, {
          errorType: 'AI_MUSIC_API_POLL_ERROR',
          jobId,
          externalJobId: job.externalJobId
        });
        // Continue to return current job status if API polling fails
      }
    }

    // Return job status from storage (whether in terminal state or still processing)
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
export const handler = withRateLimit(musicStatusHandler);
