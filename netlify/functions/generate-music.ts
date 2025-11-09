/**
 * Generate Music Endpoint
 *
 * Asynchronous music generation using AI Music API.
 * Creates a job and returns job ID with status URL for polling.
 *
 * @endpoint POST /api/generate-music
 * @version 1.0.0
 */

import type { Handler, HandlerEvent } from '@netlify/functions';
import { AIMusicClient } from './shared/clients/ai-music.js';
import { safeValidateMusicRequest, formatValidationError } from './shared/validation.js';
import {
  generateJobId,
  successJobCreatedResponse,
  formatSuccessResponse,
  formatErrorResponse,
  errorResponse,
  CORS_PREFLIGHT_HEADERS,
} from './shared/utils.js';
import { createJob, updateJob } from './shared/storage/job-store.js';
import { Logger } from './shared/logger.js';
import { withRateLimit } from './shared/rate-limiter.js';
import { ZodError } from 'zod';

// ============================================================================
// Constants
// ============================================================================

const AI_MUSIC_API_KEY = process.env.AI_MUSIC_API_KEY;

/**
 * Estimated time for music generation in seconds
 * This is shown to the user when the job is created
 */
const ESTIMATED_COMPLETION_TIME_SECONDS = 90; // 1.5 minutes average

// ============================================================================
// Main Handler
// ============================================================================

/**
 * Netlify Function handler for music generation
 *
 * Flow:
 * 1. Validates request body
 * 2. Generates UUID for job tracking
 * 3. Creates job in storage with pending status
 * 4. Calls AI Music API to start generation
 * 5. Stores external job ID from API
 * 6. Returns job ID and status URL for polling
 *
 * @param event - Netlify function event
 * @returns HTTP response with job ID or error
 */
const musicHandler: Handler = async (
  event: HandlerEvent
) => {
  // Initialize logger
  const logger = new Logger(event, '/api/generate-music');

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
    bodySize: event.body?.length || 0,
    hasBody: !!event.body,
  });

  // Only allow POST method
  if (event.httpMethod !== 'POST') {
    logger.logWarning('Invalid HTTP method', {
      attemptedMethod: event.httpMethod,
      allowedMethods: ['POST', 'OPTIONS']
    });
    const response = formatErrorResponse(
      'INVALID_PARAMETERS',
      errorResponse(
        'INVALID_PARAMETERS',
        `Method ${event.httpMethod} not allowed. Use POST.`,
        { allowedMethods: ['POST', 'OPTIONS'] },
        false
      )
    );
    logger.logResponse(response.statusCode);
    return response;
  }

  try {
    // Validate API key is configured
    if (!AI_MUSIC_API_KEY) {
      logger.logError(new Error('AI_MUSIC_API_KEY not configured'), {
        configError: 'Missing API key'
      });
      const response = formatErrorResponse(
        'INTERNAL_ERROR',
        errorResponse(
          'INTERNAL_ERROR',
          'Server configuration error: AI_MUSIC_API_KEY not set',
          undefined,
          false
        )
      );
      logger.logResponse(response.statusCode);
      return response;
    }

    // Parse and validate request body
    let requestBody: any;
    try {
      requestBody = JSON.parse(event.body || '{}');
      logger.logDebug('Request body parsed successfully');
    } catch (parseError) {
      logger.logError(parseError as Error, {
        errorType: 'JSON_PARSE_ERROR',
        bodyPreview: event.body?.substring(0, 100)
      });
      const response = formatErrorResponse(
        'INVALID_PARAMETERS',
        errorResponse(
          'INVALID_PARAMETERS',
          'Invalid JSON in request body',
          { error: parseError instanceof Error ? parseError.message : String(parseError) },
          false
        )
      );
      logger.logResponse(response.statusCode);
      return response;
    }

    // Validate request using Zod schema
    const validationResult = safeValidateMusicRequest(requestBody);
    if (!validationResult.success) {
      const validationError = validationResult.error as ZodError;
      logger.logWarning('Request validation failed', {
        validationErrors: validationError.errors,
        errorCount: validationError.errors.length
      });
      const response = formatErrorResponse(
        'INVALID_PARAMETERS',
        errorResponse(
          'INVALID_PARAMETERS',
          formatValidationError(validationError),
          { validationErrors: validationError.errors },
          false
        )
      );
      logger.logResponse(response.statusCode);
      return response;
    }

    const validatedRequest = validationResult.data;
    logger.logInfo('Request validated successfully', {
      mood: validatedRequest.mood,
      style: validatedRequest.style,
      duration: validatedRequest.duration,
      model: validatedRequest.model
    });

    // Generate unique job ID
    const jobId = generateJobId();
    logger.logInfo('Generated job ID', { jobId });

    // Create job in storage with pending status
    try {
      await createJob(jobId, 'music', validatedRequest);
      logger.logInfo('Job created in storage', { jobId, type: 'music' });
    } catch (storageError) {
      logger.logError(storageError as Error, {
        errorType: 'STORAGE_ERROR',
        operation: 'createJob',
        jobId
      });
      const response = formatErrorResponse(
        'STORAGE_ERROR',
        errorResponse(
          'STORAGE_ERROR',
          'Failed to create job tracking entry',
          { error: storageError instanceof Error ? storageError.message : String(storageError) },
          false
        )
      );
      logger.logResponse(response.statusCode);
      return response;
    }

    // Initialize AI Music client
    logger.logDebug('Initializing AI Music client');
    const aiMusicClient = new AIMusicClient({
      apiKey: AI_MUSIC_API_KEY,
      timeoutMs: 30000, // 30 second timeout for job creation
      retryConfig: {
        maxRetries: 3,
        initialDelayMs: 1000,
        maxDelayMs: 30000,
        backoffMultiplier: 2,
      },
    });

    // Start music generation via AI Music API
    let externalJobId: string;
    try {
      logger.logInfo('Starting music generation via AI Music API', { jobId });
      const apiCallStart = Date.now();
      const musicJobResponse = await aiMusicClient.generateMusic(validatedRequest);
      const apiCallDuration = Date.now() - apiCallStart;
      externalJobId = musicJobResponse.jobId;

      logger.logInfo('AI Music API job created', {
        jobId,
        externalJobId,
        apiCallDuration,
        apiCallDurationMs: `${apiCallDuration}ms`
      });

      // Update job with external job ID and processing status
      await updateJob(jobId, {
        externalJobId: musicJobResponse.jobId,
        status: musicJobResponse.status === 'pending' ? 'pending' : 'processing',
        message: 'Music generation started',
      });
      logger.logInfo('Job updated with external job ID', { jobId, externalJobId });
    } catch (apiError: any) {
      logger.logError(apiError, {
        errorType: 'AI_MUSIC_API_ERROR',
        jobId,
        operation: 'generateMusic'
      });

      // Update job status to failed
      try {
        await updateJob(jobId, {
          status: 'failed',
          progress: 0,
          error: {
            code: apiError.details?.errorCode || 'API_ERROR',
            message: apiError.message || 'Failed to start music generation',
            timestamp: new Date().toISOString(),
            retryable: apiError.details?.retryable || false,
          },
        });
        logger.logInfo('Job status updated to failed', { jobId });
      } catch (updateError) {
        logger.logError(updateError as Error, {
          errorType: 'STORAGE_ERROR',
          operation: 'updateJob',
          jobId,
          context: 'Failed to update job status after API error'
        });
      }

      // Return error to client
      if (apiError.details?.errorCode) {
        const response = formatErrorResponse(
          apiError.details.errorCode,
          errorResponse(
            apiError.details.errorCode,
            apiError.message || 'Music generation failed to start',
            apiError.details,
            apiError.details.retryable || false
          )
        );
        logger.logResponse(response.statusCode, { errorCode: apiError.details.errorCode });
        return response;
      }

      // Unexpected error
      const response = formatErrorResponse(
        'API_ERROR',
        errorResponse(
          'API_ERROR',
          'An unexpected error occurred while starting music generation',
          {
            error: apiError instanceof Error ? apiError.message : String(apiError),
          },
          false
        )
      );
      logger.logResponse(response.statusCode, { errorType: 'API_ERROR' });
      return response;
    }

    // Return successful job created response
    const response = successJobCreatedResponse(
      jobId,
      '/api/generate-music/status',
      ESTIMATED_COMPLETION_TIME_SECONDS
    );

    logger.logInfo('Music generation job created successfully', {
      jobId,
      externalJobId,
      estimatedTime: ESTIMATED_COMPLETION_TIME_SECONDS
    });
    const httpResponse = formatSuccessResponse(response);
    logger.logResponse(httpResponse.statusCode, { jobId });
    return httpResponse;
  } catch (error: any) {
    // Handle unexpected errors
    logger.logError(error, {
      errorType: 'UNEXPECTED_ERROR',
      unexpected: true
    });
    const response = formatErrorResponse(
      'INTERNAL_ERROR',
      errorResponse(
        'INTERNAL_ERROR',
        'An unexpected error occurred during music generation',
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
export const handler = withRateLimit(musicHandler);
