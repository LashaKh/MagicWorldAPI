/**
 * Rate Limiting Middleware for AI Media Generation API
 *
 * Implements per-IP rate limiting with in-memory storage and automatic cleanup.
 * Prevents API abuse by limiting requests to 10 per minute per IP address.
 *
 * Features:
 * - Per-IP tracking using a sliding window approach
 * - Automatic cleanup of expired entries
 * - Returns 429 status with Retry-After header when limit exceeded
 * - Middleware pattern for easy integration with any endpoint
 * - Configurable rate limits and time windows
 *
 * @module shared/rate-limiter
 * @version 1.0.0
 */

import type { Handler, HandlerEvent, HandlerContext } from '@netlify/functions';
import { createErrorResponse, ERROR_STATUS_MAP } from './errors';
import { CORS_HEADERS } from './utils';

// ============================================================================
// Types
// ============================================================================

/**
 * Configuration options for rate limiting
 */
export interface RateLimitConfig {
  /** Maximum number of requests allowed in the time window */
  maxRequests: number;
  /** Time window in milliseconds */
  windowMs: number;
  /** Custom message to return when rate limit is exceeded */
  message?: string;
}

/**
 * Information about a single request timestamp
 */
interface RequestTimestamp {
  /** When the request was made */
  timestamp: number;
}

/**
 * Tracks requests for a specific IP address
 */
interface RateLimitEntry {
  /** IP address being tracked */
  ip: string;
  /** Array of request timestamps within the current window */
  requests: RequestTimestamp[];
  /** Last time this entry was accessed (for cleanup) */
  lastAccessed: number;
}

/**
 * Result of checking rate limit for a request
 */
export interface RateLimitResult {
  /** Whether the request is allowed */
  allowed: boolean;
  /** Current number of requests in the window */
  currentCount: number;
  /** Maximum allowed requests */
  limit: number;
  /** Time until the oldest request expires (milliseconds) */
  retryAfter?: number;
}

// ============================================================================
// Constants
// ============================================================================

/**
 * Default rate limit configuration: 10 requests per minute
 */
export const DEFAULT_RATE_LIMIT: RateLimitConfig = {
  maxRequests: 10,
  windowMs: 60 * 1000, // 1 minute
  message: 'Too many requests. Please try again later.',
};

/**
 * How often to run cleanup of expired entries (5 minutes)
 */
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

/**
 * How long to keep inactive entries before cleanup (10 minutes)
 */
const ENTRY_EXPIRY_MS = 10 * 60 * 1000;

// ============================================================================
// In-Memory Storage
// ============================================================================

/**
 * In-memory store for rate limit tracking
 * Maps IP address to rate limit entry
 *
 * Note: This is an in-memory store and will be reset when the function
 * cold-starts. For production, consider using a distributed cache like
 * Redis or Netlify Blobs with TTL support.
 */
const rateLimitStore = new Map<string, RateLimitEntry>();

/**
 * Timestamp of last cleanup run
 */
let lastCleanup = Date.now();

// ============================================================================
// Core Rate Limiting Logic
// ============================================================================

/**
 * Extracts the client IP address from the request event
 * Handles various proxy headers and fallbacks
 *
 * @param event - Netlify function event
 * @returns Client IP address
 *
 * @example
 * ```typescript
 * const ip = getClientIp(event);
 * // Returns: "192.168.1.1"
 * ```
 */
export function getClientIp(event: HandlerEvent): string {
  // Check common proxy headers first
  const forwardedFor = event.headers['x-forwarded-for'];
  if (forwardedFor) {
    // X-Forwarded-For can contain multiple IPs, use the first one
    return forwardedFor.split(',')[0].trim();
  }

  // Check other common headers
  const realIp = event.headers['x-real-ip'];
  if (realIp) {
    return realIp;
  }

  const clientIp = event.headers['client-ip'];
  if (clientIp) {
    return clientIp;
  }

  // Fallback to Netlify's headers
  const netlifyIp = event.headers['x-nf-client-connection-ip'];
  if (netlifyIp) {
    return netlifyIp;
  }

  // Last resort fallback
  return 'unknown';
}

/**
 * Removes expired request timestamps from an entry
 * Uses a sliding window approach
 *
 * @param entry - The rate limit entry to clean
 * @param windowMs - The time window in milliseconds
 * @returns The cleaned entry
 */
function removeExpiredRequests(
  entry: RateLimitEntry,
  windowMs: number
): RateLimitEntry {
  const now = Date.now();
  const cutoff = now - windowMs;

  entry.requests = entry.requests.filter((req) => req.timestamp > cutoff);
  entry.lastAccessed = now;

  return entry;
}

/**
 * Cleans up old entries from the store
 * Removes entries that haven't been accessed recently
 */
function cleanupStore(): void {
  const now = Date.now();

  // Only run cleanup if enough time has passed
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) {
    return;
  }

  const cutoff = now - ENTRY_EXPIRY_MS;
  const ipsToRemove: string[] = [];

  // Find entries to remove
  for (const [ip, entry] of rateLimitStore.entries()) {
    if (entry.lastAccessed < cutoff) {
      ipsToRemove.push(ip);
    }
  }

  // Remove expired entries
  for (const ip of ipsToRemove) {
    rateLimitStore.delete(ip);
  }

  lastCleanup = now;
}

/**
 * Checks if a request should be rate limited
 * Returns information about the current rate limit status
 *
 * @param ip - Client IP address
 * @param config - Rate limit configuration
 * @returns Rate limit check result
 *
 * @example
 * ```typescript
 * const result = checkRateLimit('192.168.1.1', DEFAULT_RATE_LIMIT);
 * if (!result.allowed) {
 *   console.log(`Rate limited. Retry after ${result.retryAfter}ms`);
 * }
 * ```
 */
export function checkRateLimit(
  ip: string,
  config: RateLimitConfig = DEFAULT_RATE_LIMIT
): RateLimitResult {
  // Run periodic cleanup
  cleanupStore();

  const now = Date.now();

  // Get or create entry for this IP
  let entry = rateLimitStore.get(ip);

  if (!entry) {
    entry = {
      ip,
      requests: [],
      lastAccessed: now,
    };
    rateLimitStore.set(ip, entry);
  }

  // Remove expired requests
  entry = removeExpiredRequests(entry, config.windowMs);

  // Check if limit exceeded
  const currentCount = entry.requests.length;
  const allowed = currentCount < config.maxRequests;

  // Calculate retry-after time
  let retryAfter: number | undefined;
  if (!allowed && entry.requests.length > 0) {
    // Time until oldest request expires
    const oldestTimestamp = entry.requests[0].timestamp;
    const timeUntilExpiry = config.windowMs - (now - oldestTimestamp);
    retryAfter = Math.ceil(timeUntilExpiry / 1000); // Convert to seconds
  }

  return {
    allowed,
    currentCount,
    limit: config.maxRequests,
    retryAfter,
  };
}

/**
 * Records a request for rate limiting
 * Should be called after checking if the request is allowed
 *
 * @param ip - Client IP address
 *
 * @example
 * ```typescript
 * const result = checkRateLimit(ip);
 * if (result.allowed) {
 *   recordRequest(ip);
 *   // Process the request...
 * }
 * ```
 */
export function recordRequest(ip: string): void {
  const now = Date.now();
  const entry = rateLimitStore.get(ip);

  if (entry) {
    entry.requests.push({ timestamp: now });
    entry.lastAccessed = now;
  }
}

// ============================================================================
// Middleware
// ============================================================================

/**
 * Rate limiting middleware for Netlify Functions
 * Wraps an existing handler with rate limiting logic
 *
 * @param handler - The original Netlify function handler
 * @param config - Optional rate limit configuration
 * @returns A new handler with rate limiting applied
 *
 * @example
 * ```typescript
 * // In your Netlify function
 * import { withRateLimit } from './shared/rate-limiter';
 *
 * const myHandler: Handler = async (event, context) => {
 *   // Your endpoint logic here
 *   return {
 *     statusCode: 200,
 *     body: JSON.stringify({ success: true }),
 *   };
 * };
 *
 * // Export with rate limiting
 * export const handler = withRateLimit(myHandler);
 *
 * // Or with custom config
 * export const handler = withRateLimit(myHandler, {
 *   maxRequests: 5,
 *   windowMs: 30 * 1000, // 30 seconds
 * });
 * ```
 */
export function withRateLimit(
  handler: Handler,
  config: RateLimitConfig = DEFAULT_RATE_LIMIT
): Handler {
  return async (event: HandlerEvent, context: HandlerContext) => {
    // Get client IP
    const ip = getClientIp(event);

    // Check rate limit
    const result = checkRateLimit(ip, config);

    if (!result.allowed) {
      // Rate limit exceeded - return 429 response
      const errorResponse = createErrorResponse(
        'RATE_LIMIT_EXCEEDED',
        config.message || DEFAULT_RATE_LIMIT.message,
        {
          limit: result.limit,
          currentCount: result.currentCount,
          retryAfter: result.retryAfter,
        },
        result.retryAfter
      );

      const headers: Record<string, string> = {
        ...CORS_HEADERS,
      };

      // Add Retry-After header
      if (result.retryAfter) {
        headers['Retry-After'] = result.retryAfter.toString();
      }

      // Add rate limit headers for client information
      headers['X-RateLimit-Limit'] = result.limit.toString();
      headers['X-RateLimit-Remaining'] = '0';
      headers['X-RateLimit-Reset'] = result.retryAfter
        ? (Date.now() + result.retryAfter * 1000).toString()
        : Date.now().toString();

      return {
        statusCode: ERROR_STATUS_MAP['RATE_LIMIT_EXCEEDED'] || 429,
        headers,
        body: JSON.stringify(errorResponse),
      };
    }

    // Record this request
    recordRequest(ip);

    // Add rate limit headers to response
    const response = await handler(event, context);

    // Handle void responses (shouldn't happen in practice)
    if (!response) {
      return {
        statusCode: 500,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          success: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Handler returned no response',
            timestamp: new Date().toISOString(),
          },
        }),
      };
    }

    // Calculate remaining requests
    const remaining = Math.max(0, result.limit - (result.currentCount + 1));

    // Add rate limit information headers
    const enhancedHeaders = {
      ...(response.headers || {}),
      'X-RateLimit-Limit': result.limit.toString(),
      'X-RateLimit-Remaining': remaining.toString(),
      'X-RateLimit-Reset': (Date.now() + config.windowMs).toString(),
    };

    return {
      ...response,
      headers: enhancedHeaders,
    };
  };
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Gets current rate limit statistics for an IP address
 * Useful for debugging and monitoring
 *
 * @param ip - Client IP address
 * @param config - Rate limit configuration
 * @returns Current rate limit status
 *
 * @example
 * ```typescript
 * const stats = getRateLimitStats('192.168.1.1');
 * console.log(`Requests: ${stats.currentCount}/${stats.limit}`);
 * ```
 */
export function getRateLimitStats(
  ip: string,
  config: RateLimitConfig = DEFAULT_RATE_LIMIT
): RateLimitResult {
  return checkRateLimit(ip, config);
}

/**
 * Resets rate limit for a specific IP address
 * Useful for testing or administrative actions
 *
 * @param ip - Client IP address to reset
 *
 * @example
 * ```typescript
 * // Reset rate limit for a specific IP
 * resetRateLimit('192.168.1.1');
 * ```
 */
export function resetRateLimit(ip: string): void {
  rateLimitStore.delete(ip);
}

/**
 * Clears all rate limit data
 * Useful for testing or system maintenance
 *
 * @example
 * ```typescript
 * // Clear all rate limit data
 * clearAllRateLimits();
 * ```
 */
export function clearAllRateLimits(): void {
  rateLimitStore.clear();
  lastCleanup = Date.now();
}

/**
 * Gets the total number of tracked IP addresses
 * Useful for monitoring memory usage
 *
 * @returns Number of IPs currently being tracked
 *
 * @example
 * ```typescript
 * const count = getTrackedIpCount();
 * console.log(`Tracking ${count} IP addresses`);
 * ```
 */
export function getTrackedIpCount(): number {
  return rateLimitStore.size;
}

// ============================================================================
// Export Default Config
// ============================================================================

/**
 * Re-export default configuration for convenience
 */
export { DEFAULT_RATE_LIMIT as defaultConfig };
