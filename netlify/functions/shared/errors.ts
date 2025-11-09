/**
 * Error Handling Utilities for AI Media Generation API
 *
 * This module provides error response creation and HTTP status code mapping
 * for standardized error handling across all API endpoints.
 *
 * @module shared/errors
 */

import type { ErrorCode, ErrorResponse } from './types';

/**
 * Maps error codes to HTTP status codes
 * Used to set appropriate HTTP response status for each error type
 *
 * @constant
 */
export const ERROR_STATUS_MAP: Record<ErrorCode, number> = {
  // Client errors (4xx)
  INVALID_PROMPT: 400,
  INVALID_PARAMETERS: 400,
  PROMPT_TOO_LONG: 400,
  UNAUTHORIZED: 401,
  CONTENT_POLICY_VIOLATION: 422,
  RATE_LIMIT_EXCEEDED: 429,

  // Server errors (5xx)
  API_ERROR: 502,
  SERVICE_UNAVAILABLE: 503,
  TIMEOUT: 504,
  INTERNAL_ERROR: 500,
  JOB_NOT_FOUND: 404,
  STORAGE_ERROR: 500,
} as const;

/**
 * Default error messages for each error code
 * Used when no custom message is provided
 *
 * @constant
 */
const DEFAULT_ERROR_MESSAGES: Record<ErrorCode, string> = {
  INVALID_PROMPT: 'The prompt is invalid or missing',
  INVALID_PARAMETERS: 'One or more request parameters are invalid',
  PROMPT_TOO_LONG: 'The prompt exceeds the maximum allowed length',
  UNAUTHORIZED: 'Authentication is required or invalid',
  CONTENT_POLICY_VIOLATION: 'The request violates content policy guidelines',
  RATE_LIMIT_EXCEEDED: 'Too many requests, please try again later',
  API_ERROR: 'External API returned an error',
  SERVICE_UNAVAILABLE: 'The requested service is temporarily unavailable',
  TIMEOUT: 'The request timed out',
  INTERNAL_ERROR: 'An internal server error occurred',
  JOB_NOT_FOUND: 'The requested job was not found',
  STORAGE_ERROR: 'Failed to access storage',
} as const;

/**
 * Determines if an error is retryable based on error code
 *
 * @constant
 */
const RETRYABLE_ERRORS: Set<ErrorCode> = new Set([
  'RATE_LIMIT_EXCEEDED',
  'SERVICE_UNAVAILABLE',
  'TIMEOUT',
  'API_ERROR',
  'STORAGE_ERROR',
]);

/**
 * Creates a standardized error response
 *
 * @param code - The machine-readable error code
 * @param message - Optional human-readable error message (uses default if not provided)
 * @param details - Optional additional error context
 * @param retryAfter - Optional seconds to wait before retrying (for rate limits)
 * @returns A properly formatted ErrorResponse object
 *
 * @example
 * ```typescript
 * // With custom message
 * const response = createErrorResponse(
 *   'RATE_LIMIT_EXCEEDED',
 *   'You have made too many requests. Please wait 30 seconds.',
 *   { requestsAttempted: 101 },
 *   60
 * );
 *
 * // With default message
 * const response = createErrorResponse('JOB_NOT_FOUND');
 *
 * // Using in an endpoint
 * return {
 *   statusCode: ERROR_STATUS_MAP['INVALID_PARAMETERS'],
 *   body: JSON.stringify(createErrorResponse('INVALID_PARAMETERS')),
 * };
 * ```
 */
export function createErrorResponse(
  code: ErrorCode,
  message?: string,
  details?: Record<string, any>,
  retryAfter?: number
): ErrorResponse {
  return {
    success: false,
    error: {
      code,
      message: message || DEFAULT_ERROR_MESSAGES[code],
      details,
      timestamp: new Date().toISOString(),
      retryable: RETRYABLE_ERRORS.has(code),
      retryAfter,
    },
  };
}

/**
 * Gets the HTTP status code for an error code
 *
 * @param code - The error code
 * @returns The HTTP status code (default 500 if not found)
 *
 * @example
 * ```typescript
 * const status = getStatusCodeForError('RATE_LIMIT_EXCEEDED'); // 429
 * const status = getStatusCodeForError('INVALID_PARAMETERS');  // 400
 * ```
 */
export function getStatusCodeForError(code: ErrorCode): number {
  return ERROR_STATUS_MAP[code] || 500;
}

/**
 * Creates an error response with HTTP headers for Netlify Functions
 *
 * @param code - The error code
 * @param message - Optional human-readable error message
 * @param details - Optional additional error context
 * @param retryAfter - Optional seconds to wait before retrying
 * @returns An object with statusCode and body suitable for Netlify Functions
 *
 * @example
 * ```typescript
 * // In a Netlify Function
 * export const handler = async (event: HandlerEvent) => {
 *   try {
 *     // ... validation
 *   } catch (error) {
 *     return createErrorHandler('INVALID_PARAMETERS', error.message);
 *   }
 * };
 * ```
 */
export function createErrorHandler(
  code: ErrorCode,
  message?: string,
  details?: Record<string, any>,
  retryAfter?: number
): { statusCode: number; body: string; headers?: Record<string, string> } {
  const statusCode = getStatusCodeForError(code);
  const errorResponse = createErrorResponse(code, message, details, retryAfter);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  // Add Retry-After header for rate limiting
  if (retryAfter) {
    headers['Retry-After'] = retryAfter.toString();
  }

  return {
    statusCode,
    body: JSON.stringify(errorResponse),
    headers,
  };
}

/**
 * Converts a caught error (Error or unknown) into a standard error response
 * Useful for handling unexpected errors in try-catch blocks
 *
 * @param error - The caught error (Error, string, or unknown)
 * @param defaultCode - The error code to use if error type is unknown
 * @returns A properly formatted ErrorResponse
 *
 * @example
 * ```typescript
 * try {
 *   await externalApiCall();
 * } catch (error) {
 *   return {
 *     statusCode: 502,
 *     body: JSON.stringify(normalizeError(error, 'API_ERROR')),
 *   };
 * }
 * ```
 */
export function normalizeError(
  error: Error | string | unknown,
  defaultCode: ErrorCode = 'INTERNAL_ERROR'
): ErrorResponse {
  let message = 'An unexpected error occurred';

  if (error instanceof Error) {
    message = error.message;
  } else if (typeof error === 'string') {
    message = error;
  }

  return createErrorResponse(defaultCode, message);
}

/**
 * Type guard to check if a value is a valid error code
 *
 * @param code - The value to check
 * @returns True if the value is a valid ErrorCode
 *
 * @example
 * ```typescript
 * if (isErrorCode(someValue)) {
 *   const response = createErrorResponse(someValue);
 * }
 * ```
 */
export function isErrorCode(code: any): code is ErrorCode {
  return code in ERROR_STATUS_MAP;
}

/**
 * Gets all available error codes
 *
 * @returns Array of valid error codes
 *
 * @example
 * ```typescript
 * const codes = getErrorCodes();
 * console.log(codes); // ['INVALID_PROMPT', 'UNAUTHORIZED', ...]
 * ```
 */
export function getErrorCodes(): ErrorCode[] {
  return Object.keys(ERROR_STATUS_MAP) as ErrorCode[];
}

/**
 * Gets all retryable error codes
 *
 * @returns Array of retryable error codes
 *
 * @example
 * ```typescript
 * const retryableCodes = getRetryableErrors();
 * if (retryableCodes.includes(error.code)) {
 *   // Implement retry logic
 * }
 * ```
 */
export function getRetryableErrors(): ErrorCode[] {
  return Array.from(RETRYABLE_ERRORS);
}

/**
 * Checks if an error code is retryable
 *
 * @param code - The error code to check
 * @returns True if the error is retryable
 *
 * @example
 * ```typescript
 * if (isRetryable('RATE_LIMIT_EXCEEDED')) {
 *   // Implement exponential backoff
 * }
 * ```
 */
export function isRetryable(code: ErrorCode): boolean {
  return RETRYABLE_ERRORS.has(code);
}

/**
 * Creates a structured error with context for debugging
 * Includes stack trace and additional metadata
 *
 * @param code - The error code
 * @param message - Human-readable message
 * @param context - Additional context (request ID, user ID, etc.)
 * @returns ErrorResponse with details
 *
 * @example
 * ```typescript
 * const error = createContextualError(
 *   'API_ERROR',
 *   'Gemini API failed',
 *   { requestId: '123', endpoint: '/api/generate-image' }
 * );
 * ```
 */
export function createContextualError(
  code: ErrorCode,
  message: string,
  context?: Record<string, any>
): ErrorResponse {
  return createErrorResponse(code, message, {
    context,
    timestamp: new Date().toISOString(),
  });
}
