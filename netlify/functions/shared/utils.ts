/**
 * Common Utilities for AI Media Generation API
 *
 * Provides shared utilities used across all API endpoints:
 * - Job ID generation (UUID v4)
 * - CORS headers and configuration
 * - Response helper functions
 * - Timestamp utilities
 * - Request/response formatting
 *
 * @version 1.0.0
 */

import { v4 as uuidv4 } from 'uuid';
import type {
  ImageGenerationResponse,
  JobCreatedResponse,
  JobStatusResponse,
  HealthCheckResponse,
  ErrorResponse,
  ErrorCode,
} from './types';

// ============================================================================
// Constants
// ============================================================================

/**
 * Standard CORS headers for all API endpoints
 * Allows requests from any origin during development
 * Should be restricted in production based on actual requirements
 */
export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS, PUT, DELETE',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
  'Access-Control-Max-Age': '3600',
  'Content-Type': 'application/json',
} as const;

/**
 * CORS headers specifically for preflight OPTIONS requests
 */
export const CORS_PREFLIGHT_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS, PUT, DELETE',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
  'Access-Control-Max-Age': '3600',
} as const;

/**
 * Content-Type header for JSON responses
 */
export const JSON_CONTENT_TYPE = 'application/json';

/**
 * Standard response headers including CORS
 */
export const RESPONSE_HEADERS = {
  ...CORS_HEADERS,
  'Content-Type': JSON_CONTENT_TYPE,
} as const;

// ============================================================================
// Job ID Generation
// ============================================================================

/**
 * Generates a unique job ID using UUID v4
 * Used for tracking async operations (music, video generation)
 *
 * @returns UUID v4 string (format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx)
 * @example
 * const jobId = generateJobId();
 * // Returns: "550e8400-e29b-41d4-a716-446655440000"
 */
export function generateJobId(): string {
  return uuidv4();
}

/**
 * Validates if a string is a valid UUID v4 format
 * Useful for validating job IDs from requests
 *
 * @param jobId - The job ID string to validate
 * @returns true if valid UUID v4, false otherwise
 * @example
 * isValidJobId("550e8400-e29b-41d4-a716-446655440000") // true
 * isValidJobId("invalid-id") // false
 */
export function isValidJobId(jobId: string): boolean {
  const uuidv4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidv4Pattern.test(jobId);
}

// ============================================================================
// Timestamp Utilities
// ============================================================================

/**
 * Gets the current timestamp in ISO 8601 format
 * Used for timestamping responses and logs
 *
 * @returns ISO 8601 formatted timestamp (e.g., "2024-01-15T10:30:00.000Z")
 * @example
 * const timestamp = getCurrentTimestamp();
 * // Returns: "2024-01-15T10:30:00.000Z"
 */
export function getCurrentTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Gets a timestamp N seconds in the future
 * Useful for calculating estimated completion times
 *
 * @param seconds - Number of seconds to add to current time
 * @returns ISO 8601 formatted future timestamp
 * @example
 * const futureTime = getTimestampInSeconds(60);
 * // Returns timestamp 60 seconds from now
 */
export function getTimestampInSeconds(seconds: number): string {
  const future = new Date(Date.now() + seconds * 1000);
  return future.toISOString();
}

/**
 * Converts milliseconds to human-readable duration string
 * Used for displaying estimated times in responses
 *
 * @param milliseconds - Duration in milliseconds
 * @returns Human-readable string (e.g., "30 seconds", "2 minutes", "1 minute 30 seconds")
 * @example
 * formatDuration(30000) // "30 seconds"
 * formatDuration(90000) // "1 minute 30 seconds"
 * formatDuration(120000) // "2 minutes"
 */
export function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.round(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes === 0) {
    return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
  }

  if (seconds === 0) {
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  }

  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
}

// ============================================================================
// Response Helpers
// ============================================================================

/**
 * Creates a successful image generation response
 * Includes the base64-encoded image with data URL prefix
 *
 * @param image - Base64-encoded image with data URL prefix (e.g., "data:image/png;base64,...")
 * @param mimeType - MIME type of the image (e.g., "image/png", "image/jpeg")
 * @returns Formatted image generation response
 * @example
 * const response = successImageResponse(
 *   "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA...",
 *   "image/png"
 * );
 */
export function successImageResponse(
  image: string,
  mimeType: string
): ImageGenerationResponse {
  return {
    success: true,
    image,
    mimeType,
    generatedAt: getCurrentTimestamp(),
  };
}

/**
 * Creates a job created response for async operations
 * Includes job ID and polling URL for status checks
 *
 * @param jobId - The unique job identifier
 * @param statusUrlPath - API path for polling status (e.g., "/api/generate-music/status/{jobId}")
 * @param estimatedSeconds - Estimated completion time in seconds
 * @returns Formatted job created response
 * @example
 * const response = successJobCreatedResponse(
 *   "550e8400-e29b-41d4-a716-446655440000",
 *   "/api/generate-music/status",
 *   60
 * );
 */
export function successJobCreatedResponse(
  jobId: string,
  statusUrlPath: string,
  estimatedSeconds: number
): JobCreatedResponse {
  return {
    success: true,
    jobId,
    statusUrl: `${statusUrlPath}/${jobId}`,
    estimatedTime: formatDuration(estimatedSeconds * 1000),
  };
}

/**
 * Creates a job status response for polling requests
 * Includes current status, progress, and optional result/error
 *
 * @param jobId - The unique job identifier
 * @param status - Current job status ('pending', 'processing', 'completed', 'failed')
 * @param progress - Completion percentage (0-100)
 * @param message - Optional human-readable status message
 * @param result - Optional generation result when completed
 * @param error - Optional error details when failed
 * @returns Formatted job status response
 * @example
 * const response = successJobStatusResponse(
 *   "550e8400-e29b-41d4-a716-446655440000",
 *   "processing",
 *   50,
 *   "Generating music...",
 *   undefined,
 *   undefined
 * );
 */
export function successJobStatusResponse(
  jobId: string,
  status: 'pending' | 'processing' | 'completed' | 'failed',
  progress: number,
  message?: string,
  result?: any,
  error?: any
): JobStatusResponse {
  return {
    jobId,
    status,
    progress: Math.min(Math.max(progress, 0), 100), // Clamp between 0-100
    message,
    ...(result && { result }),
    ...(error && { error }),
  };
}

/**
 * Creates a health check response
 * Used by the /api/health endpoint to report system status
 *
 * @param status - Overall system health status ('healthy', 'degraded', 'unhealthy')
 * @param services - Object containing status of each external service
 * @returns Formatted health check response
 * @example
 * const response = successHealthCheckResponse(
 *   "healthy",
 *   {
 *     gemini: { status: 'ok', latency: 150 },
 *     aiMusic: { status: 'ok', latency: 200 },
 *     falAi: { status: 'ok', latency: 180 }
 *   }
 * );
 */
export function successHealthCheckResponse(
  status: 'healthy' | 'degraded' | 'unhealthy',
  services: any
): HealthCheckResponse {
  return {
    status,
    services,
    timestamp: getCurrentTimestamp(),
  };
}

/**
 * Creates a standard error response
 * Follows the API's error response format with machine-readable code
 *
 * @param code - Machine-readable error code (e.g., 'INVALID_PROMPT', 'API_ERROR')
 * @param message - Human-readable error message
 * @param details - Optional additional error context
 * @param retryable - Whether the client should retry this request
 * @param retryAfter - Optional seconds to wait before retrying (for rate limits)
 * @returns Formatted error response
 * @example
 * const response = errorResponse(
 *   'INVALID_PROMPT',
 *   'Prompt must not be empty',
 *   { providedLength: 0 },
 *   false
 * );
 */
export function errorResponse(
  code: ErrorCode,
  message: string,
  details?: Record<string, any>,
  retryable: boolean = false,
  retryAfter?: number
): ErrorResponse {
  return {
    success: false,
    error: {
      code,
      message,
      details,
      timestamp: getCurrentTimestamp(),
      retryable,
      retryAfter,
    },
  };
}

// ============================================================================
// HTTP Status Code Mapping
// ============================================================================

/**
 * Maps error codes to HTTP status codes
 * Used when formatting error responses
 */
export const ERROR_STATUS_MAP: Record<ErrorCode, number> = {
  INVALID_PROMPT: 400,
  INVALID_PARAMETERS: 400,
  PROMPT_TOO_LONG: 400,
  UNAUTHORIZED: 401,
  CONTENT_POLICY_VIOLATION: 422,
  RATE_LIMIT_EXCEEDED: 429,
  API_ERROR: 502,
  SERVICE_UNAVAILABLE: 503,
  TIMEOUT: 504,
  INTERNAL_ERROR: 500,
  JOB_NOT_FOUND: 404,
  STORAGE_ERROR: 500,
} as const;

/**
 * Gets the HTTP status code for a given error code
 * Defaults to 500 (Internal Server Error) if code not found
 *
 * @param errorCode - The error code to look up
 * @returns HTTP status code
 * @example
 * getStatusCode('INVALID_PROMPT') // 400
 * getStatusCode('API_ERROR') // 502
 */
export function getStatusCode(errorCode: ErrorCode): number {
  return ERROR_STATUS_MAP[errorCode] ?? 500;
}

// ============================================================================
// Request Utilities
// ============================================================================

/**
 * Safely parses a JSON body, returning null on error
 * Used for parsing request bodies without throwing exceptions
 *
 * @param body - Raw request body string
 * @returns Parsed JSON object or null if parsing fails
 * @example
 * const data = safeJsonParse('{"prompt": "a cat"}');
 * // Returns: { prompt: "a cat" }
 *
 * const invalid = safeJsonParse('invalid json');
 * // Returns: null
 */
export function safeJsonParse(body: string): Record<string, any> | null {
  try {
    return JSON.parse(body) as Record<string, any>;
  } catch {
    return null;
  }
}

/**
 * Extracts and validates job ID from request URL
 * Handles paths like "/generate-music/status/{jobId}"
 *
 * @param path - The request path
 * @param pathPattern - Pattern to match (e.g., "/api/generate-music/status")
 * @returns The job ID if found and valid, null otherwise
 * @example
 * const jobId = extractJobId(
 *   "/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000",
 *   "/api/generate-music/status"
 * );
 * // Returns: "550e8400-e29b-41d4-a716-446655440000"
 */
export function extractJobId(path: string, pathPattern: string): string | null {
  const pattern = new RegExp(`^${pathPattern}/([a-f0-9-]+)$`);
  const match = path.match(pattern);

  if (!match || !match[1]) {
    return null;
  }

  const jobId = match[1];
  return isValidJobId(jobId) ? jobId : null;
}

// ============================================================================
// Response Formatting
// ============================================================================

/**
 * Formats a response with CORS headers for Netlify Functions
 * Used to wrap all endpoint responses
 *
 * @param statusCode - HTTP status code (e.g., 200, 400, 500)
 * @param body - Response body object to be JSON stringified
 * @param headers - Optional additional headers to merge with CORS headers
 * @returns Netlify Function response object
 * @example
 * return formatResponse(200, { success: true, data: ... });
 * // Returns: { statusCode: 200, headers: {...}, body: "..." }
 */
export function formatResponse(
  statusCode: number,
  body: Record<string, any>,
  headers?: Record<string, string>
): { statusCode: number; headers: Record<string, string>; body: string } {
  return {
    statusCode,
    headers: {
      ...RESPONSE_HEADERS,
      ...headers,
    },
    body: JSON.stringify(body),
  };
}

/**
 * Formats a successful response
 * Convenience wrapper for formatResponse with 200 status code
 *
 * @param body - Response body object
 * @param headers - Optional additional headers
 * @returns Netlify Function response object
 * @example
 * return formatSuccessResponse({ success: true, data: ... });
 */
export function formatSuccessResponse(
  body: Record<string, any>,
  headers?: Record<string, string>
): { statusCode: number; headers: Record<string, string>; body: string } {
  return formatResponse(200, body, headers);
}

/**
 * Formats an error response with appropriate HTTP status code
 * Convenience wrapper that uses error code to determine status
 *
 * @param errorCode - Error code for status code lookup
 * @param body - Error response body object
 * @param headers - Optional additional headers
 * @returns Netlify Function response object
 * @example
 * return formatErrorResponse('INVALID_PROMPT', errorResponse(...));
 */
export function formatErrorResponse(
  errorCode: ErrorCode,
  body: ErrorResponse,
  headers?: Record<string, string>
): { statusCode: number; headers: Record<string, string>; body: string } {
  const statusCode = getStatusCode(errorCode);
  return formatResponse(statusCode, body, headers);
}

// ============================================================================
// Type Guards and Validators
// ============================================================================

/**
 * Checks if a value is a valid object (not null, not array)
 * Used for request body validation
 *
 * @param value - Value to check
 * @returns true if value is a non-null, non-array object
 * @example
 * isObject({}) // true
 * isObject(null) // false
 * isObject([]) // false
 */
export function isObject(value: any): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Safely gets a string value from an object, with optional trimming
 * Returns undefined if property doesn't exist or is not a string
 *
 * @param obj - Object to read from
 * @param key - Property key
 * @param trim - Whether to trim whitespace (default: true)
 * @returns String value or undefined
 * @example
 * getString({ prompt: "  hello  " }, "prompt") // "hello"
 * getString({}, "missing") // undefined
 */
export function getString(obj: Record<string, any>, key: string, trim: boolean = true): string | undefined {
  const value = obj[key];
  if (typeof value !== 'string') {
    return undefined;
  }
  return trim ? value.trim() : value;
}

/**
 * Safely gets a number value from an object
 * Returns undefined if property doesn't exist or is not a number
 *
 * @param obj - Object to read from
 * @param key - Property key
 * @returns Number value or undefined
 * @example
 * getNumber({ duration: 60 }, "duration") // 60
 * getNumber({}, "missing") // undefined
 */
export function getNumber(obj: Record<string, any>, key: string): number | undefined {
  const value = obj[key];
  return typeof value === 'number' ? value : undefined;
}

/**
 * Safely gets a boolean value from an object
 * Returns undefined if property doesn't exist or is not a boolean
 *
 * @param obj - Object to read from
 * @param key - Property key
 * @returns Boolean value or undefined
 * @example
 * getBoolean({ instrumental: true }, "instrumental") // true
 * getBoolean({}, "missing") // undefined
 */
export function getBoolean(obj: Record<string, any>, key: string): boolean | undefined {
  const value = obj[key];
  return typeof value === 'boolean' ? value : undefined;
}
