# Task: Apply Rate Limiting Middleware to All API Endpoints

## Overview
Apply the rate limiting middleware (`withRateLimit()` from `netlify/functions/shared/rate-limiter.ts`) to all API endpoints to protect against API abuse.

## Todo Items

- [ ] Apply rate limiting to `/api/generate-image` endpoint
  - Wrap handler with `withRateLimit()` using default config (10 req/min)

- [ ] Apply rate limiting to `/api/generate-music` endpoint
  - Wrap handler with `withRateLimit()` using default config (10 req/min)

- [ ] Apply rate limiting to `/api/generate-music/status/:jobId` endpoint
  - Wrap handler with `withRateLimit()` using default config (10 req/min)

- [ ] Apply rate limiting to `/api/generate-video` endpoint
  - Wrap handler with `withRateLimit()` using default config (10 req/min)

- [ ] Apply rate limiting to `/api/generate-video/status/:jobId` endpoint
  - Wrap handler with `withRateLimit()` using default config (10 req/min)

- [ ] Apply rate limiting to `/api/health` endpoint
  - Wrap handler with `withRateLimit()` using higher limits (60 req/min for health monitoring)

- [ ] Mark task T072 as complete in tasks.md

## Implementation Notes
- The `withRateLimit()` function is already implemented in `netlify/functions/shared/rate-limiter.ts`
- Default rate limit: 10 requests per minute per IP
- Health endpoint should use higher limits since it's used for monitoring
- All endpoints already have CORS headers, so no conflicts expected
- The middleware automatically adds rate limit headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`
- Returns 429 status with `Retry-After` header when limit exceeded
