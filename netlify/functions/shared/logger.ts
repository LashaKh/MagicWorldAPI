/**
 * Logging Utility for Netlify Functions
 *
 * Provides consistent structured logging across all serverless functions.
 * Logs are output to console.log which are captured by Netlify's logging system.
 *
 * Features:
 * - Request/Response logging with timestamps
 * - Error logging with stack traces
 * - Performance metrics (execution time)
 * - Structured JSON output for easy parsing
 *
 * @version 1.0.0
 */

import type { HandlerEvent } from '@netlify/functions';

// ============================================================================
// Types
// ============================================================================

export interface LogContext {
  endpoint: string;
  method: string;
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

export interface PerformanceMetrics {
  startTime: number;
  duration?: number;
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get current timestamp in ISO format
 */
function getTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Extract client IP from Netlify event
 * Checks headers in order of preference
 */
function extractClientIP(event: HandlerEvent): string {
  return (
    event.headers['x-forwarded-for']?.split(',')[0].trim() ||
    event.headers['x-real-ip'] ||
    event.headers['client-ip'] ||
    'unknown'
  );
}

/**
 * Generate a simple request ID for tracking
 */
function generateRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}


// ============================================================================
// Logger Class
// ============================================================================

export class Logger {
  private context: LogContext;
  private metrics: PerformanceMetrics;
  private requestId: string;

  constructor(event: HandlerEvent, endpoint: string) {
    this.requestId = generateRequestId();
    this.context = {
      endpoint,
      method: event.httpMethod,
      requestId: this.requestId,
      ip: extractClientIP(event),
      userAgent: event.headers['user-agent'] || 'unknown',
    };
    this.metrics = {
      startTime: Date.now(),
    };
  }

  /**
   * Log incoming request details
   */
  logRequest(additionalData?: Record<string, any>): void {
    console.log(
      JSON.stringify({
        level: 'info',
        type: 'request',
        timestamp: getTimestamp(),
        requestId: this.requestId,
        endpoint: this.context.endpoint,
        method: this.context.method,
        ip: this.context.ip,
        userAgent: this.context.userAgent,
        ...additionalData,
      })
    );
  }

  /**
   * Log response details with performance metrics
   */
  logResponse(statusCode: number, additionalData?: Record<string, any>): void {
    this.metrics.duration = Date.now() - this.metrics.startTime;

    console.log(
      JSON.stringify({
        level: 'info',
        type: 'response',
        timestamp: getTimestamp(),
        requestId: this.requestId,
        endpoint: this.context.endpoint,
        method: this.context.method,
        statusCode,
        duration: this.metrics.duration,
        durationMs: `${this.metrics.duration}ms`,
        ...additionalData,
      })
    );
  }

  /**
   * Log error with stack trace
   */
  logError(error: Error | any, additionalData?: Record<string, any>): void {
    this.metrics.duration = Date.now() - this.metrics.startTime;

    const errorLog: any = {
      level: 'error',
      type: 'error',
      timestamp: getTimestamp(),
      requestId: this.requestId,
      endpoint: this.context.endpoint,
      method: this.context.method,
      duration: this.metrics.duration,
      error: {
        message: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : 'UnknownError',
        stack: error instanceof Error ? error.stack : undefined,
      },
      ...additionalData,
    };

    // Add error details if available (from ApiError)
    if (error.details) {
      errorLog.error.details = error.details;
    }

    console.error(JSON.stringify(errorLog));
  }

  /**
   * Log general info message
   */
  logInfo(message: string, additionalData?: Record<string, any>): void {
    console.log(
      JSON.stringify({
        level: 'info',
        type: 'info',
        timestamp: getTimestamp(),
        requestId: this.requestId,
        endpoint: this.context.endpoint,
        message,
        ...additionalData,
      })
    );
  }

  /**
   * Log warning message
   */
  logWarning(message: string, additionalData?: Record<string, any>): void {
    console.warn(
      JSON.stringify({
        level: 'warn',
        type: 'warning',
        timestamp: getTimestamp(),
        requestId: this.requestId,
        endpoint: this.context.endpoint,
        message,
        ...additionalData,
      })
    );
  }

  /**
   * Log debug message (only in development)
   */
  logDebug(message: string, additionalData?: Record<string, any>): void {
    if (process.env.NODE_ENV !== 'production') {
      console.log(
        JSON.stringify({
          level: 'debug',
          type: 'debug',
          timestamp: getTimestamp(),
          requestId: this.requestId,
          endpoint: this.context.endpoint,
          message,
          ...additionalData,
        })
      );
    }
  }

  /**
   * Get current request ID
   */
  getRequestId(): string {
    return this.requestId;
  }

  /**
   * Get current execution duration
   */
  getDuration(): number {
    return Date.now() - this.metrics.startTime;
  }
}

// ============================================================================
// Standalone Logging Functions (for backward compatibility)
// ============================================================================

/**
 * Simple request logger for quick logging without Logger instance
 */
export function logRequest(
  endpoint: string,
  method: string,
  ip: string,
  additionalData?: Record<string, any>
): void {
  console.log(
    JSON.stringify({
      level: 'info',
      type: 'request',
      timestamp: getTimestamp(),
      endpoint,
      method,
      ip,
      ...additionalData,
    })
  );
}

/**
 * Simple response logger for quick logging without Logger instance
 */
export function logResponse(
  endpoint: string,
  statusCode: number,
  duration: number,
  additionalData?: Record<string, any>
): void {
  console.log(
    JSON.stringify({
      level: 'info',
      type: 'response',
      timestamp: getTimestamp(),
      endpoint,
      statusCode,
      duration,
      durationMs: `${duration}ms`,
      ...additionalData,
    })
  );
}

/**
 * Simple error logger for quick logging without Logger instance
 */
export function logError(
  endpoint: string,
  error: Error | any,
  additionalData?: Record<string, any>
): void {
  console.error(
    JSON.stringify({
      level: 'error',
      type: 'error',
      timestamp: getTimestamp(),
      endpoint,
      error: {
        message: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : 'UnknownError',
        stack: error instanceof Error ? error.stack : undefined,
      },
      ...additionalData,
    })
  );
}
