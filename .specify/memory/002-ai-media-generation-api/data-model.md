# Data Model: AI Media Generation API

**Feature**: 002-ai-media-generation-api
**Phase**: 1 (Design)
**Date**: 2025-11-08

## Overview

This document defines the data structures used across the AI Media Generation API. The model supports three media types (image, music, video) with both synchronous and asynchronous generation patterns.

**Key Principles**:
- Simple, flat structures (avoid deep nesting)
- Type-safe schemas
- Consistent error formats
- Support for job-based async operations

---

## Core Entities

### 1. GenerationJob

Represents an asynchronous media generation request (music or video).

**Purpose**: Track long-running generation jobs across function invocations

**Schema**:
```typescript
interface GenerationJob {
  // Identity
  jobId: string;              // UUID v4, e.g., "550e8400-e29b-41d4-a716-446655440000"
  type: 'music' | 'video';    // Media type being generated

  // Status
  status: JobStatus;          // Current job state
  progress: number;           // 0-100 percentage

  // Request data
  prompt: string;             // Original user prompt
  parameters: JobParameters;  // Type-specific parameters (union type)

  // Timestamps
  createdAt: string;          // ISO 8601, e.g., "2025-11-08T10:00:00Z"
  updatedAt: string;          // ISO 8601, last status update
  completedAt?: string;       // ISO 8601, when status became 'completed' or 'failed'

  // Results
  result?: GenerationResult;  // Available when status is 'completed'
  error?: ErrorDetails;       // Available when status is 'failed'

  // Metadata
  estimatedTime?: string;     // Human-readable, e.g., "60-120 seconds"
  webhookUrl?: string;        // Optional callback URL
}
```

**Invariants**:
- `jobId` MUST be unique across all jobs
- `progress` MUST be 0-100
- `completedAt` MUST be set when status is 'completed' or 'failed'
- `result` MUST exist when status is 'completed'
- `error` MUST exist when status is 'failed'

**Storage Location**: Netlify Blobs (key: `jobs:{jobId}`)

**TTL**: 24 hours after completion (cleanup old jobs)

---

### 2. JobStatus

**Enum Values**:
```typescript
type JobStatus =
  | 'pending'      // Job created, not yet started
  | 'processing'   // Job in progress
  | 'completed'    // Job finished successfully
  | 'failed';      // Job failed with error
```

**State Transitions**:
```
pending → processing → completed
                    ↘ failed
```

**Invalid Transitions** (must be prevented):
- `completed` → `processing`
- `failed` → `processing`
- `completed` → `pending`

---

### 3. JobParameters

**Union Type** based on media type:

```typescript
type JobParameters = MusicParameters | VideoParameters;

interface MusicParameters {
  mood?: string;              // e.g., "epic", "calm", "energetic"
  style?: string;             // e.g., "orchestral", "electronic", "rock"
  duration?: number;          // Seconds, e.g., 30, 60, 120
  lyrics?: string;            // Optional lyrics text
  model?: MusicModel;         // Which AI model to use
  instrumental?: boolean;     // True for instrumental, false for vocal
}

interface VideoParameters {
  duration?: number;          // Seconds, default 5
  resolution?: VideoResolution;  // Optional quality setting
}

type MusicModel = 'suno' | 'producer' | 'nuro';
type VideoResolution = '480p' | '720p' | '1080p';
```

**Defaults**:
- `MusicParameters.duration`: 30 seconds
- `MusicParameters.model`: 'suno'
- `MusicParameters.instrumental`: false
- `VideoParameters.duration`: 5 seconds
- `VideoParameters.resolution`: '720p'

**Validation Rules**:
- `duration`: Must be positive integer
- Music duration: 10-300 seconds
- Video duration: 1-60 seconds
- `mood`, `style`: Max 100 characters, alphanumeric + spaces
- `lyrics`: Max 5000 characters

---

### 4. GenerationResult

**Union Type** based on media type:

```typescript
type GenerationResult = ImageResult | MusicResult | VideoResult;

interface ImageResult {
  type: 'image';
  data: string;               // Base64-encoded image with data URL prefix
                              // e.g., "data:image/png;base64,iVBORw0KGgo..."
  mimeType: string;           // e.g., "image/png", "image/jpeg"
  sizeBytes?: number;         // Optional file size
}

interface MusicResult {
  type: 'music';
  url: string;                // CDN URL to download music file
  duration: number;           // Actual duration in seconds
  format: AudioFormat;        // File format
  sizeBytes?: number;         // File size in bytes
}

interface VideoResult {
  type: 'video';
  url: string;                // CDN URL to download video file
  duration: number;           // Actual duration in seconds
  format: VideoFormat;        // File format
  resolution: string;         // e.g., "1024x576"
  sizeBytes?: number;         // File size in bytes
}

type AudioFormat = 'mp3' | 'wav' | 'aac';
type VideoFormat = 'mp4' | 'webm' | 'mov';
```

**Usage**:
- Images: Return data directly as base64 (synchronous)
- Music/Video: Return URLs to CDN-hosted files (asynchronous)

---

### 5. ErrorDetails

**Purpose**: Consistent error information across all endpoints

```typescript
interface ErrorDetails {
  code: ErrorCode;            // Machine-readable error code
  message: string;            // Human-readable error message
  details?: Record<string, any>; // Optional additional context
  timestamp: string;          // ISO 8601 when error occurred
  retryable?: boolean;        // True if client should retry
  retryAfter?: number;        // Seconds to wait before retry (for rate limits)
}

type ErrorCode =
  // Client errors (4xx)
  | 'INVALID_PROMPT'          // Prompt missing or invalid format
  | 'INVALID_PARAMETERS'      // Parameters validation failed
  | 'PROMPT_TOO_LONG'         // Prompt exceeds length limit
  | 'UNAUTHORIZED'            // Invalid or missing API key
  | 'CONTENT_POLICY_VIOLATION' // Generated content violates policies
  | 'RATE_LIMIT_EXCEEDED'     // Too many requests

  // Server errors (5xx)
  | 'API_ERROR'               // Third-party API returned error
  | 'SERVICE_UNAVAILABLE'     // Third-party API down
  | 'TIMEOUT'                 // Operation exceeded time limit
  | 'INTERNAL_ERROR'          // Unexpected server error
  | 'JOB_NOT_FOUND'           // Job ID doesn't exist
  | 'STORAGE_ERROR';          // Failed to save/retrieve job state
```

**HTTP Status Mapping**:
```typescript
const ERROR_STATUS_MAP: Record<ErrorCode, number> = {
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
};
```

---

## Request/Response DTOs

### Image Generation

**Request DTO**:
```typescript
interface ImageGenerationRequest {
  prompt: string;             // Required, 1-1000 characters
}
```

**Response DTO (Success)**:
```typescript
interface ImageGenerationResponse {
  success: true;
  image: string;              // Base64 with data URL prefix
  mimeType: string;           // e.g., "image/png"
  generatedAt: string;        // ISO 8601 timestamp
}
```

**Response DTO (Error)**:
```typescript
interface ErrorResponse {
  success: false;
  error: ErrorDetails;
}
```

---

### Music Generation

**Request DTO**:
```typescript
interface MusicGenerationRequest {
  prompt?: string;            // Optional text description
  mood?: string;              // Optional mood descriptor
  style?: string;             // Optional style descriptor
  duration?: number;          // Optional duration in seconds
  lyrics?: string;            // Optional lyrics
  model?: MusicModel;         // Optional model selection
  instrumental?: boolean;     // Optional instrumental flag
}
```

**Response DTO (Job Created)**:
```typescript
interface JobCreatedResponse {
  success: true;
  jobId: string;              // UUID
  statusUrl: string;          // URL to poll for status
  estimatedTime: string;      // e.g., "60-120 seconds"
}
```

**Status Response DTO (Processing)**:
```typescript
interface JobStatusResponse {
  jobId: string;
  status: JobStatus;
  progress: number;           // 0-100
  message?: string;           // Human-readable status message
  result?: GenerationResult;  // Present when completed
  error?: ErrorDetails;       // Present when failed
}
```

---

### Video Generation

**Request DTO**:
```typescript
interface VideoGenerationRequest {
  prompt: string;             // Required, 1-1000 characters
  duration?: number;          // Optional, seconds (default 5)
  webhookUrl?: string;        // Optional callback URL
}
```

**Response DTO**: Same as Music Generation (JobCreatedResponse, JobStatusResponse)

---

## Health Check

**Response DTO**:
```typescript
interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  services: {
    gemini: ServiceHealth;
    aiMusic: ServiceHealth;
    falAi: ServiceHealth;
  };
  timestamp: string;          // ISO 8601
}

interface ServiceHealth {
  status: 'ok' | 'error' | 'unknown';
  latency?: number;           // Response time in ms
  lastChecked?: string;       // ISO 8601
  error?: string;             // Error message if status is 'error'
}
```

---

## Validation Rules

### Prompt Validation
```typescript
const PROMPT_VALIDATION = {
  minLength: 1,
  maxLength: 1000,
  pattern: /^[\w\s\.,!?'-]+$/,  // Alphanumeric + common punctuation
  sanitize: true,                // Remove potentially harmful characters
};
```

### Duration Validation
```typescript
const DURATION_VALIDATION = {
  music: {
    min: 10,      // seconds
    max: 300,     // seconds (5 minutes)
  },
  video: {
    min: 1,       // seconds
    max: 60,      // seconds (1 minute)
  },
};
```

### Job ID Validation
```typescript
const JOB_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// UUID v4 format
```

---

## Database Schema (Netlify Blobs)

### Job Storage

**Key Pattern**: `jobs:{jobId}`

**Value**: JSON-serialized GenerationJob

**Example**:
```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "type": "music",
  "status": "completed",
  "progress": 100,
  "prompt": "epic orchestral battle music",
  "parameters": {
    "mood": "epic",
    "style": "orchestral",
    "duration": 60,
    "model": "suno",
    "instrumental": false
  },
  "createdAt": "2025-11-08T10:00:00Z",
  "updatedAt": "2025-11-08T10:02:15Z",
  "completedAt": "2025-11-08T10:02:15Z",
  "result": {
    "type": "music",
    "url": "https://cdn.aimusicapi.ai/music/abc123.mp3",
    "duration": 60,
    "format": "mp3",
    "sizeBytes": 2048000
  }
}
```

### Indexes (if needed)

For querying jobs by status or user (future):
- `jobs:status:{status}` → Set of job IDs
- `jobs:user:{userId}` → Set of job IDs (if auth added)

**Note**: Netlify Blobs is key-value only; complex queries not supported. Consider upgrading to Upstash Redis if advanced querying needed.

---

## Type Guards

**Purpose**: Runtime type validation for TypeScript

```typescript
function isJobStatus(value: any): value is JobStatus {
  return ['pending', 'processing', 'completed', 'failed'].includes(value);
}

function isMusicParameters(params: any): params is MusicParameters {
  return typeof params === 'object' &&
         (params.mood === undefined || typeof params.mood === 'string');
  // ... additional checks
}

function isValidJobId(id: string): boolean {
  return JOB_ID_PATTERN.test(id);
}
```

---

## Constants

```typescript
export const CONSTANTS = {
  // Timeouts (milliseconds)
  GEMINI_TIMEOUT: 15000,          // 15 seconds
  AI_MUSIC_TIMEOUT: 300000,       // 5 minutes
  FAL_AI_TIMEOUT: 600000,         // 10 minutes

  // Retry configuration
  MAX_RETRIES: 3,
  RETRY_DELAY_MS: 1000,           // Exponential backoff base

  // Job cleanup
  JOB_TTL_HOURS: 24,              // Delete jobs after 24 hours

  // Rate limiting
  RATE_LIMIT_WINDOW_MS: 60000,    // 1 minute
  RATE_LIMIT_MAX_REQUESTS: 10,    // Per IP per window

  // Validation
  MAX_PROMPT_LENGTH: 1000,
  MAX_LYRICS_LENGTH: 5000,
  MIN_MUSIC_DURATION: 10,
  MAX_MUSIC_DURATION: 300,
  MIN_VIDEO_DURATION: 1,
  MAX_VIDEO_DURATION: 60,
} as const;
```

---

## Migration Strategy

Since this is a greenfield project, no migrations needed. However, for future schema changes:

**Version 1.0.0** (Initial):
- All entities defined above

**Future Versioning**:
- Add `schemaVersion` field to GenerationJob
- Implement migration functions for schema changes
- Maintain backward compatibility for 1 major version

**Example**:
```typescript
interface GenerationJob {
  schemaVersion: string;  // e.g., "1.0.0"
  // ... other fields
}

function migrateJob(job: any): GenerationJob {
  if (job.schemaVersion === '1.0.0') {
    return job;
  }
  // Apply migrations
  throw new Error(`Unknown schema version: ${job.schemaVersion}`);
}
```

---

## Testing Strategy

### Unit Tests
- Validate all type guards
- Test enum transitions (JobStatus)
- Validate constraints (duration, prompt length)

### Integration Tests
- Test job creation and storage
- Test job retrieval and updates
- Test TTL cleanup

### Contract Tests
- Validate request/response DTOs match API contracts
- Test error response formats

---

## References

- TypeScript Handbook: https://www.typescriptlang.org/docs/
- JSON Schema: https://json-schema.org/
- UUID v4 Spec: https://tools.ietf.org/html/rfc4122
- ISO 8601 Timestamps: https://en.wikipedia.org/wiki/ISO_8601
