/**
 * Base API Client Class
 *
 * Provides core HTTP functionality for all API client implementations:
 * - Retry logic with exponential backoff
 * - Timeout handling
 * - Error mapping to standard error codes
 * - Request/response logging
 *
 * @version 1.0.0
 */

import { ErrorCode, ErrorDetails, ERROR_STATUS_MAP } from '../types.js';

// ============================================================================
// Configuration Types
// ============================================================================

export interface RetryConfig {
  /** Maximum number of retry attempts (default: 3) */
  maxRetries: number;
  /** Initial delay in milliseconds (default: 1000) */
  initialDelayMs: number;
  /** Maximum delay in milliseconds for exponential backoff (default: 30000) */
  maxDelayMs: number;
  /** Multiplier for exponential backoff (default: 2) */
  backoffMultiplier: number;
}

export interface ClientConfig {
  /** API endpoint URL */
  baseUrl: string;
  /** API key or authentication token */
  apiKey?: string;
  /** Authentication method (bearer, api-key, custom) */
  authMethod?: 'bearer' | 'api-key' | 'custom';
  /** Custom auth header value (for authMethod: 'custom') */
  customAuthHeader?: string;
  /** Request timeout in milliseconds (default: 30000) */
  timeoutMs?: number;
  /** Retry configuration */
  retryConfig?: Partial<RetryConfig>;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers?: Record<string, string>;
  body?: string | Record<string, any>;
  timeoutMs?: number;
  retries?: number;
}

export interface ApiResponse<T = any> {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: T;
}

// ============================================================================
// Error Types
// ============================================================================

export interface ApiErrorDetails {
  statusCode: number;
  statusText: string;
  errorCode: ErrorCode;
  message: string;
  retryable: boolean;
  details?: Record<string, any>;
}

export class ApiError extends Error {
  constructor(
    public readonly details: ApiErrorDetails,
  ) {
    super(details.message);
    this.name = 'ApiError';
  }
}

// ============================================================================
// Base Client Class
// ============================================================================

export abstract class BaseClient {
  protected config: Required<ClientConfig>;
  protected retryConfig: Required<RetryConfig>;

  constructor(config: ClientConfig) {
    this.retryConfig = {
      maxRetries: config.retryConfig?.maxRetries ?? 3,
      initialDelayMs: config.retryConfig?.initialDelayMs ?? 1000,
      maxDelayMs: config.retryConfig?.maxDelayMs ?? 30000,
      backoffMultiplier: config.retryConfig?.backoffMultiplier ?? 2,
    };

    this.config = {
      baseUrl: config.baseUrl,
      apiKey: config.apiKey ?? '',
      authMethod: config.authMethod ?? 'bearer',
      customAuthHeader: config.customAuthHeader ?? '',
      timeoutMs: config.timeoutMs ?? 30000,
      retryConfig: this.retryConfig,
    };
  }

  /**
   * Make an HTTP request with retry logic and error handling
   * @param endpoint API endpoint (relative to baseUrl)
   * @param options Request options
   * @returns Promise<ApiResponse>
   */
  protected async request<T = any>(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const { maxRetries } = this.retryConfig;
    let lastError: ApiError | null = null;

    // Attempt request with retries
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await this.executeRequest<T>(endpoint, options);
      } catch (error) {
        lastError = error as ApiError;

        // Check if error is retryable
        if (!lastError.details.retryable || attempt === maxRetries) {
          throw error;
        }

        // Calculate exponential backoff delay
        const delayMs = this.calculateBackoffDelay(attempt);
        await this.sleep(delayMs);
      }
    }

    // Should not reach here, but throw last error if we do
    throw lastError;
  }

  /**
   * Execute a single HTTP request without retry
   * @private
   */
  private async executeRequest<T = any>(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const url = new URL(endpoint, this.config.baseUrl).toString();
    const timeoutMs = options.timeoutMs ?? this.config.timeoutMs;

    // Prepare request headers
    const headers = this.buildHeaders(options.headers ?? {});

    // Prepare request body
    let body: string | undefined;
    if (options.body) {
      body = typeof options.body === 'string'
        ? options.body
        : JSON.stringify(options.body);
    }

    // Create abort controller for timeout
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

    try {
      // Make HTTP request
      const response = await fetch(url, {
        method: options.method ?? 'GET',
        headers,
        body,
        signal: controller.signal,
      });

      clearTimeout(timeoutHandle);

      // Parse response headers as object
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      // Parse response body
      let data: T;
      const contentType = responseHeaders['content-type'] ?? '';

      if (contentType.includes('application/json')) {
        data = (await response.json()) as T;
      } else if (contentType.includes('text')) {
        data = (await response.text()) as T;
      } else {
        data = (await response.blob()) as T;
      }

      // Check for HTTP errors
      if (!response.ok) {
        throw this.mapErrorResponse(
          response.status,
          response.statusText,
          data,
        );
      }

      return {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
        data,
      };
    } catch (error) {
      clearTimeout(timeoutHandle);

      // Handle abort (timeout)
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw this.createApiError(
          504,
          'Gateway Timeout',
          'TIMEOUT',
          'Request exceeded timeout duration',
          true,
        );
      }

      // Handle fetch errors
      if (error instanceof TypeError) {
        throw this.createApiError(
          502,
          'Bad Gateway',
          'SERVICE_UNAVAILABLE',
          `Network error: ${error.message}`,
          true,
        );
      }

      // Re-throw if already an ApiError
      if (error instanceof ApiError) {
        throw error;
      }

      // Handle unknown errors
      throw this.createApiError(
        500,
        'Internal Server Error',
        'INTERNAL_ERROR',
        `Unexpected error: ${error instanceof Error ? error.message : String(error)}`,
        false,
      );
    }
  }

  /**
   * Build request headers with authentication
   * @private
   */
  private buildHeaders(customHeaders: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...customHeaders,
    };

    // Add authentication header
    if (this.config.apiKey) {
      const authValue = this.buildAuthHeader();
      if (authValue) {
        headers['Authorization'] = authValue;
      }
    }

    return headers;
  }

  /**
   * Build authorization header value
   * @private
   */
  private buildAuthHeader(): string {
    const { authMethod, apiKey, customAuthHeader } = this.config;

    if (authMethod === 'custom') {
      return customAuthHeader;
    }

    if (authMethod === 'bearer') {
      return `Bearer ${apiKey}`;
    }

    if (authMethod === 'api-key') {
      return `ApiKey ${apiKey}`;
    }

    return '';
  }

  /**
   * Map HTTP error responses to standard error codes
   * @private
   */
  private mapErrorResponse(
    statusCode: number,
    statusText: string,
    responseBody: any,
  ): ApiError {
    // Try to extract error code from response body
    let errorCode: ErrorCode = 'API_ERROR';
    let message = statusText;

    if (typeof responseBody === 'object' && responseBody !== null) {
      // Check for common error response formats
      if ('error' in responseBody && typeof responseBody.error === 'object') {
        if ('code' in responseBody.error && typeof responseBody.error.code === 'string') {
          errorCode = responseBody.error.code as ErrorCode;
        }
        if ('message' in responseBody.error) {
          message = responseBody.error.message;
        }
      } else if ('message' in responseBody) {
        message = responseBody.message;
      } else if ('error' in responseBody && typeof responseBody.error === 'string') {
        message = responseBody.error;
      }
    }

    // Map HTTP status codes to error codes if not already set
    if (errorCode === 'API_ERROR') {
      switch (statusCode) {
        case 400:
          errorCode = 'INVALID_PARAMETERS';
          break;
        case 401:
          errorCode = 'UNAUTHORIZED';
          break;
        case 404:
          errorCode = 'JOB_NOT_FOUND';
          break;
        case 422:
          errorCode = 'CONTENT_POLICY_VIOLATION';
          break;
        case 429:
          errorCode = 'RATE_LIMIT_EXCEEDED';
          break;
        case 502:
          errorCode = 'API_ERROR';
          break;
        case 503:
          errorCode = 'SERVICE_UNAVAILABLE';
          break;
        case 504:
          errorCode = 'TIMEOUT';
          break;
        default:
          if (statusCode >= 500) {
            errorCode = 'INTERNAL_ERROR';
          }
          break;
      }
    }

    // Determine if error is retryable
    const retryable = statusCode >= 500 || statusCode === 408 || statusCode === 429;

    return this.createApiError(
      statusCode,
      statusText,
      errorCode,
      message,
      retryable,
      responseBody?.details,
    );
  }

  /**
   * Create an ApiError instance
   * @protected
   */
  protected createApiError(
    statusCode: number,
    statusText: string,
    errorCode: ErrorCode,
    message: string,
    retryable: boolean,
    details?: Record<string, any>,
  ): ApiError {
    return new ApiError({
      statusCode,
      statusText,
      errorCode,
      message,
      retryable,
      details,
    });
  }

  /**
   * Calculate exponential backoff delay
   * @protected
   */
  protected calculateBackoffDelay(attemptNumber: number): number {
    const { initialDelayMs, maxDelayMs, backoffMultiplier } = this.retryConfig;

    const exponentialDelay = initialDelayMs * Math.pow(backoffMultiplier, attemptNumber);
    const delayWithJitter = exponentialDelay * (0.5 + Math.random() * 0.5);

    return Math.min(delayWithJitter, maxDelayMs);
  }

  /**
   * Sleep for specified duration
   * @private
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Create error response object matching API contract
   * @protected
   */
  protected createErrorDetails(
    apiError: ApiError,
  ): ErrorDetails {
    return {
      code: apiError.details.errorCode,
      message: apiError.details.message,
      details: apiError.details.details,
      timestamp: new Date().toISOString(),
      retryable: apiError.details.retryable,
      retryAfter: apiError.details.errorCode === 'RATE_LIMIT_EXCEEDED' ? 60 : undefined,
    };
  }

  /**
   * Get HTTP status code for error
   * @protected
   */
  protected getHttpStatus(errorCode: ErrorCode): number {
    return ERROR_STATUS_MAP[errorCode] ?? 500;
  }
}
