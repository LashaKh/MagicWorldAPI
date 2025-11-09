/**
 * TypeScript Type Definitions for AI Media Generation API
 *
 * These types mirror the OpenAPI specification and provide compile-time
 * type safety for both client and server implementations.
 *
 * @version 1.0.0
 * @see openapi.yaml for the canonical API contract
 */

// ============================================================================
// Core Types
// ============================================================================

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type MusicModel = 'suno' | 'producer' | 'nuro';

export type AudioFormat = 'mp3' | 'wav' | 'aac';

export type VideoFormat = 'mp4' | 'webm' | 'mov';

export type ErrorCode =
  // Client errors (4xx)
  | 'INVALID_PROMPT'
  | 'INVALID_PARAMETERS'
  | 'PROMPT_TOO_LONG'
  | 'UNAUTHORIZED'
  | 'CONTENT_POLICY_VIOLATION'
  | 'RATE_LIMIT_EXCEEDED'
  // Server errors (5xx)
  | 'API_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'TIMEOUT'
  | 'INTERNAL_ERROR'
  | 'JOB_NOT_FOUND'
  | 'STORAGE_ERROR';

export type ServiceStatus = 'ok' | 'error' | 'unknown';

export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy';

// ============================================================================
// Request Types
// ============================================================================

export interface ImageGenerationRequest {
  /** Text description of the image to generate (1-1000 characters) */
  prompt: string;
}

export interface MusicGenerationRequest {
  /** Optional text description for music generation */
  prompt?: string;
  /** Mood descriptor (e.g., epic, calm, energetic) */
  mood?: string;
  /** Music style (e.g., orchestral, electronic, rock) */
  style?: string;
  /** Duration in seconds (10-300) */
  duration?: number;
  /** Optional lyrics for vocal tracks */
  lyrics?: string;
  /** AI model to use for generation */
  model?: MusicModel;
  /** Generate instrumental (true) or vocal (false) track */
  instrumental?: boolean;
}

export interface VideoGenerationRequest {
  /** Text description of the video to generate (1-1000 characters) */
  prompt: string;
  /** Video duration in seconds (1-60) */
  duration?: number;
  /** Optional URL to receive completion notification */
  webhookUrl?: string;
}

// ============================================================================
// Response Types
// ============================================================================

export interface ImageGenerationResponse {
  success: true;
  /** Base64-encoded image with data URL prefix */
  image: string;
  /** MIME type (e.g., image/png, image/jpeg) */
  mimeType: string;
  /** ISO 8601 timestamp of generation */
  generatedAt: string;
}

export interface JobCreatedResponse {
  success: true;
  /** Unique job identifier (UUID v4) */
  jobId: string;
  /** URL to poll for job status */
  statusUrl: string;
  /** Human-readable estimated completion time */
  estimatedTime: string;
}

export interface JobStatusResponse {
  /** Job identifier */
  jobId: string;
  /** Current job status */
  status: JobStatus;
  /** Completion percentage (0-100) */
  progress: number;
  /** Optional human-readable status message */
  message?: string;
  /** Available when status is 'completed' */
  result?: GenerationResult;
  /** Available when status is 'failed' */
  error?: ErrorDetails;
}

export type GenerationResult = MusicResult | VideoResult;

export interface MusicResult {
  type: 'music';
  /** CDN URL to download music file */
  url: string;
  /** Actual duration in seconds */
  duration: number;
  /** Audio file format */
  format: AudioFormat;
  /** File size in bytes */
  sizeBytes?: number;
}

export interface VideoResult {
  type: 'video';
  /** CDN URL to download video file */
  url: string;
  /** Actual duration in seconds */
  duration: number;
  /** Video file format */
  format: VideoFormat;
  /** Video resolution (e.g., 1024x576) */
  resolution: string;
  /** File size in bytes */
  sizeBytes?: number;
  /** Optional thumbnail URL */
  thumbnailUrl?: string;
}

export interface HealthCheckResponse {
  /** Overall system health */
  status: HealthStatus;
  /** Health status of external services */
  services: {
    gemini: ServiceHealth;
    aiMusic: ServiceHealth;
    falAi: ServiceHealth;
  };
  /** ISO 8601 timestamp */
  timestamp: string;
}

export interface ServiceHealth {
  /** Service status */
  status: ServiceStatus;
  /** Response time in milliseconds */
  latency?: number;
  /** Last health check timestamp (ISO 8601) */
  lastChecked?: string;
  /** Error message if status is 'error' */
  error?: string;
}

export interface ErrorResponse {
  success: false;
  error: ErrorDetails;
}

export interface ErrorDetails {
  /** Machine-readable error code */
  code: ErrorCode;
  /** Human-readable error message */
  message: string;
  /** Optional additional error context */
  details?: Record<string, any>;
  /** ISO 8601 timestamp when error occurred */
  timestamp: string;
  /** Whether the client should retry the request */
  retryable?: boolean;
  /** Seconds to wait before retrying (for rate limits) */
  retryAfter?: number;
}

// ============================================================================
// Union Types for Type-Safe Responses
// ============================================================================

export type ApiResponse<T> = T | ErrorResponse;

export type ImageGenerationApiResponse = ApiResponse<ImageGenerationResponse>;
export type JobCreatedApiResponse = ApiResponse<JobCreatedResponse>;
export type JobStatusApiResponse = ApiResponse<JobStatusResponse>;
export type HealthCheckApiResponse = ApiResponse<HealthCheckResponse>;

// ============================================================================
// Type Guards
// ============================================================================

/**
 * Type guard to check if a response is an error response
 */
export function isErrorResponse(response: any): response is ErrorResponse {
  return response && response.success === false && 'error' in response;
}

/**
 * Type guard to check if a response is successful
 */
export function isSuccessResponse<T>(
  response: ApiResponse<T>
): response is T {
  return !isErrorResponse(response);
}

/**
 * Type guard to check if a job is completed
 */
export function isJobCompleted(
  response: JobStatusResponse
): response is JobStatusResponse & { result: GenerationResult } {
  return response.status === 'completed' && response.result !== undefined;
}

/**
 * Type guard to check if a job has failed
 */
export function isJobFailed(
  response: JobStatusResponse
): response is JobStatusResponse & { error: ErrorDetails } {
  return response.status === 'failed' && response.error !== undefined;
}

/**
 * Type guard to check if a result is a music result
 */
export function isMusicResult(result: GenerationResult): result is MusicResult {
  return result.type === 'music';
}

/**
 * Type guard to check if a result is a video result
 */
export function isVideoResult(result: GenerationResult): result is VideoResult {
  return result.type === 'video';
}

/**
 * Type guard to check if a value is a valid job status
 */
export function isValidJobStatus(value: any): value is JobStatus {
  return ['pending', 'processing', 'completed', 'failed'].includes(value);
}

/**
 * Type guard to check if a value is a valid UUID v4
 */
export function isValidJobId(value: string): boolean {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidPattern.test(value);
}

// ============================================================================
// Constants
// ============================================================================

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

export const VALIDATION_LIMITS = {
  PROMPT_MIN_LENGTH: 1,
  PROMPT_MAX_LENGTH: 1000,
  LYRICS_MAX_LENGTH: 5000,
  MUSIC_DURATION_MIN: 10,
  MUSIC_DURATION_MAX: 300,
  VIDEO_DURATION_MIN: 1,
  VIDEO_DURATION_MAX: 60,
} as const;

// ============================================================================
// Validation Helpers
// ============================================================================

/**
 * Validates an image generation request
 * @throws Error if validation fails
 */
export function validateImageRequest(request: ImageGenerationRequest): void {
  if (!request.prompt || typeof request.prompt !== 'string') {
    throw new Error('Prompt is required and must be a string');
  }
  if (
    request.prompt.length < VALIDATION_LIMITS.PROMPT_MIN_LENGTH ||
    request.prompt.length > VALIDATION_LIMITS.PROMPT_MAX_LENGTH
  ) {
    throw new Error(
      `Prompt must be between ${VALIDATION_LIMITS.PROMPT_MIN_LENGTH}-${VALIDATION_LIMITS.PROMPT_MAX_LENGTH} characters`
    );
  }
}

/**
 * Validates a music generation request
 * @throws Error if validation fails
 */
export function validateMusicRequest(request: MusicGenerationRequest): void {
  if (request.duration !== undefined) {
    if (
      typeof request.duration !== 'number' ||
      request.duration < VALIDATION_LIMITS.MUSIC_DURATION_MIN ||
      request.duration > VALIDATION_LIMITS.MUSIC_DURATION_MAX
    ) {
      throw new Error(
        `Duration must be between ${VALIDATION_LIMITS.MUSIC_DURATION_MIN}-${VALIDATION_LIMITS.MUSIC_DURATION_MAX} seconds`
      );
    }
  }

  if (request.lyrics && request.lyrics.length > VALIDATION_LIMITS.LYRICS_MAX_LENGTH) {
    throw new Error(
      `Lyrics must not exceed ${VALIDATION_LIMITS.LYRICS_MAX_LENGTH} characters`
    );
  }

  if (request.model && !['suno', 'producer', 'nuro'].includes(request.model)) {
    throw new Error('Invalid model. Must be one of: suno, producer, nuro');
  }
}

/**
 * Validates a video generation request
 * @throws Error if validation fails
 */
export function validateVideoRequest(request: VideoGenerationRequest): void {
  if (!request.prompt || typeof request.prompt !== 'string') {
    throw new Error('Prompt is required and must be a string');
  }
  if (
    request.prompt.length < VALIDATION_LIMITS.PROMPT_MIN_LENGTH ||
    request.prompt.length > VALIDATION_LIMITS.PROMPT_MAX_LENGTH
  ) {
    throw new Error(
      `Prompt must be between ${VALIDATION_LIMITS.PROMPT_MIN_LENGTH}-${VALIDATION_LIMITS.PROMPT_MAX_LENGTH} characters`
    );
  }

  if (request.duration !== undefined) {
    if (
      typeof request.duration !== 'number' ||
      request.duration < VALIDATION_LIMITS.VIDEO_DURATION_MIN ||
      request.duration > VALIDATION_LIMITS.VIDEO_DURATION_MAX
    ) {
      throw new Error(
        `Duration must be between ${VALIDATION_LIMITS.VIDEO_DURATION_MIN}-${VALIDATION_LIMITS.VIDEO_DURATION_MAX} seconds`
      );
    }
  }

  if (request.webhookUrl) {
    try {
      new URL(request.webhookUrl);
    } catch {
      throw new Error('Invalid webhook URL format');
    }
  }
}

// ============================================================================
// Error Factory
// ============================================================================

/**
 * Creates a standardized error response
 */
export function createErrorResponse(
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
      timestamp: new Date().toISOString(),
      retryable,
      retryAfter,
    },
  };
}
