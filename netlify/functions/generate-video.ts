/**
 * Generate Video Endpoint
 *
 * Asynchronous video generation using fal.ai API.
 * Creates a job, returns job ID for polling, supports optional webhooks.
 *
 * @endpoint POST /api/generate-video
 * @version 1.0.0
 */

import type { Handler, HandlerEvent } from '@netlify/functions';
import { FalAIClient } from './shared/clients/fal-ai.js';
import {
  safeValidateVideoRequest,
  formatValidationError,
} from './shared/validation.js';
import {
  generateJobId,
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

const FAL_AI_API_KEY = process.env.FAL_AI_API_KEY;

// ============================================================================
// Main Handler
// ============================================================================

/**
 * Netlify Function handler for video generation
 *
 * Creates an async job for video generation via fal.ai.
 * Returns job ID and status URL for polling.
 *
 * @param event - Netlify function event
 * @returns HTTP response with job creation details or error
 */
const videoHandler: Handler = async (
  event: HandlerEvent
) => {
  // Initialize logger
  const logger = new Logger(event, '/api/generate-video');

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
    if (!FAL_AI_API_KEY) {
      logger.logError(new Error('FAL_AI_API_KEY not configured'), {
        configError: 'Missing API key'
      });
      const response = formatErrorResponse(
        'INTERNAL_ERROR',
        errorResponse(
          'INTERNAL_ERROR',
          'Server configuration error: FAL_AI_API_KEY not set',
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
          {
            error:
              parseError instanceof Error
                ? parseError.message
                : String(parseError),
          },
          false
        )
      );
      logger.logResponse(response.statusCode);
      return response;
    }

    // Validate request using Zod schema
    const validationResult = safeValidateVideoRequest(requestBody);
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
      prompt: validatedRequest.prompt.substring(0, 50) + '...',
      duration: validatedRequest.duration,
      hasWebhook: !!validatedRequest.webhookUrl
    });

    // Generate unique job ID
    const jobId = generateJobId();
    logger.logInfo('Generated job ID', { jobId });

    // Create job entry in storage with pending status
    await createJob(jobId, 'video', {
      prompt: validatedRequest.prompt,
      duration: validatedRequest.duration,
      webhookUrl: validatedRequest.webhookUrl,
    });
    logger.logInfo('Job created in storage', { jobId, type: 'video' });

    // Initialize fal.ai client
    logger.logDebug('Initializing fal.ai client');
    const falAiClient = new FalAIClient({
      apiKey: FAL_AI_API_KEY,
      timeoutMs: 30000, // 30 second timeout
      retryConfig: {
        maxRetries: 3,
        initialDelayMs: 1000,
        maxDelayMs: 30000,
        backoffMultiplier: 2,
      },
    });

    // Start video generation job
    let externalJobResponse;
    try {
      logger.logInfo('Starting video generation via fal.ai', { jobId });
      const apiCallStart = Date.now();
      externalJobResponse = await falAiClient.createVideoJob(validatedRequest);
      const apiCallDuration = Date.now() - apiCallStart;

      logger.logInfo('fal.ai job created', {
        jobId,
        externalJobId: externalJobResponse.jobId,
        apiCallDuration,
        apiCallDurationMs: `${apiCallDuration}ms`,
        estimatedTime: externalJobResponse.estimatedTime
      });
    } catch (error: any) {
      logger.logError(error, {
        errorType: 'FAL_AI_API_ERROR',
        jobId,
        operation: 'createVideoJob'
      });

      // Update job with error status
      await updateJob(jobId, {
        status: 'failed',
        progress: 0,
        error: {
          code: error.details?.errorCode || 'API_ERROR',
          message:
            error.message || 'Failed to start video generation with fal.ai',
          timestamp: new Date().toISOString(),
          retryable: error.details?.retryable || false,
        },
      });
      logger.logInfo('Job status updated to failed', { jobId });

      // Return error to client
      if (error.details?.errorCode) {
        const response = formatErrorResponse(
          error.details.errorCode,
          errorResponse(
            error.details.errorCode,
            error.message || 'Video generation failed',
            error.details,
            error.details.retryable || false
          )
        );
        logger.logResponse(response.statusCode, { errorCode: error.details.errorCode });
        return response;
      }

      throw error;
    }

    // Store external job ID from fal.ai for polling
    await updateJob(jobId, {
      externalJobId: externalJobResponse.jobId,
      message: 'Video generation job created',
    });
    logger.logInfo('Job updated with external job ID', {
      jobId,
      externalJobId: externalJobResponse.jobId
    });

    // Return job created response
    const statusUrl = `/api/generate-video/status/${jobId}`;
    const response = {
      success: true,
      jobId,
      statusUrl,
      estimatedTime: externalJobResponse.estimatedTime,
    };

    logger.logInfo('Video generation job created successfully', {
      jobId,
      externalJobId: externalJobResponse.jobId,
      estimatedTime: externalJobResponse.estimatedTime
    });
    const httpResponse = formatSuccessResponse(response);
    logger.logResponse(httpResponse.statusCode, { jobId });
    return httpResponse;
  } catch (error: any) {
    // Handle errors from fal.ai client
    if (error.details?.errorCode) {
      // This is an ApiError from the client
      logger.logError(error, {
        errorCode: error.details.errorCode,
        retryable: error.details.retryable,
        apiError: true
      });
      const response = formatErrorResponse(
        error.details.errorCode,
        errorResponse(
          error.details.errorCode,
          error.message || 'Video generation failed',
          error.details,
          error.details.retryable || false
        )
      );
      logger.logResponse(response.statusCode, { errorCode: error.details.errorCode });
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
        'An unexpected error occurred during video generation',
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
export const handler = withRateLimit(videoHandler);
