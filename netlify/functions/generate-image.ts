/**
 * Generate Image Endpoint
 *
 * Synchronous image generation using Google Gemini API.
 * Returns base64-encoded images directly in the response.
 *
 * @endpoint POST /api/generate-image
 * @version 1.0.0
 */

import type { Handler, HandlerEvent } from '@netlify/functions';
import { GeminiClient } from './shared/clients/gemini.js';
import { safeValidateImageRequest, formatValidationError } from './shared/validation.js';
import {
  formatSuccessResponse,
  formatErrorResponse,
  errorResponse,
  CORS_PREFLIGHT_HEADERS,
} from './shared/utils.js';
import { Logger } from './shared/logger.js';
import { withRateLimit } from './shared/rate-limiter.js';
import { ZodError } from 'zod';

// ============================================================================
// Constants
// ============================================================================

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// ============================================================================
// Main Handler
// ============================================================================

/**
 * Netlify Function handler for image generation
 *
 * @param event - Netlify function event
 * @returns HTTP response with generated image or error
 */
const imageHandler: Handler = async (
  event: HandlerEvent
) => {
  // Initialize logger for this request
  const logger = new Logger(event, '/api/generate-image');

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
    if (!GEMINI_API_KEY) {
      logger.logError(new Error('GEMINI_API_KEY not configured'), {
        configError: 'Missing API key'
      });
      const response = formatErrorResponse(
        'INTERNAL_ERROR',
        errorResponse(
          'INTERNAL_ERROR',
          'Server configuration error: GEMINI_API_KEY not set',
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
      logger.logDebug('Request body parsed successfully', {
        hasPrompt: !!requestBody.prompt,
      });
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
    const validationResult = safeValidateImageRequest(requestBody);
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
      prompt: validatedRequest.prompt.substring(0, 50) + '...'
    });

    // Initialize Gemini client
    logger.logDebug('Initializing Gemini client');
    const geminiClient = new GeminiClient(GEMINI_API_KEY, {
      timeoutMs: 30000, // 30 second timeout
      retryConfig: {
        maxRetries: 3,
        initialDelayMs: 1000,
        maxDelayMs: 30000,
        backoffMultiplier: 2,
      },
    });

    // Generate image
    logger.logInfo('Starting image generation', {
      promptLength: validatedRequest.prompt.length
    });
    const imageGenerationStart = Date.now();
    const imageResponse = await geminiClient.generateImage(validatedRequest);
    const imageGenerationDuration = Date.now() - imageGenerationStart;

    logger.logInfo('Image generation successful', {
      generationDuration: imageGenerationDuration,
      generationDurationMs: `${imageGenerationDuration}ms`,
      imageSize: imageResponse.image.length
    });

    // Return successful response with CORS headers
    const response = formatSuccessResponse(imageResponse);
    logger.logResponse(response.statusCode, {
      responseSize: response.body?.length || 0,
      imageGenDuration: imageGenerationDuration
    });
    return response;
  } catch (error: any) {
    // Handle errors from Gemini client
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
          error.message || 'Image generation failed',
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
        'An unexpected error occurred during image generation',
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
export const handler = withRateLimit(imageHandler);
