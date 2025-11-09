# AI Media Generation API - Architecture Documentation

## Overview

The AI Media Generation API is a serverless platform for generating images, music, and videos using multiple AI providers. It's built on **Netlify Functions** with persistent job storage for handling asynchronous operations.

**Key Principles:**
- **Serverless-first**: Runs on Netlify Functions (no servers to manage)
- **Multiple AI providers**: Supports Gemini, AI Music API, and fal.ai
- **Hybrid sync/async**: Image generation is synchronous; music and video are asynchronous with polling
- **Job-based architecture**: Async jobs use Netlify Blobs for persistent state tracking
- **Type-safe**: Full TypeScript with Zod validation

---

## System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         CLIENT APPLICATIONS                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│  Web Browser (Testing UI)  │  Mobile App  │  Game Engine (Unity)  │  Other   │
└──────────────┬──────────────────────────────────────────────────┬────────────┘
               │                                                  │
               │ HTTPS REST API Requests                          │
               ▼                                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                      NETLIFY EDGE NETWORK                                    │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │ Route: /api/generate-image                                             │ │
│  │ Route: /api/generate-music                                             │ │
│  │ Route: /api/generate-music/status/:jobId                               │ │
│  │ Route: /api/generate-video                                             │ │
│  │ Route: /api/generate-video/status/:jobId                               │ │
│  │ Route: /api/health                                                     │ │
│  │ Route: /api/video-webhook (optional)                                   │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
└──────────────┬──────────────────────────────────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    NETLIFY FUNCTIONS (API HANDLERS)                          │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  ┌──────────────────────┐  ┌──────────────────────┐  ┌────────────────────┐ │
│  │  generate-image.ts   │  │  generate-music.ts   │  │ generate-video.ts  │ │
│  │  (Synchronous)       │  │  (Asynchronous)      │  │ (Asynchronous)     │ │
│  │                      │  │                      │  │                    │ │
│  │  1. Validate input   │  │  1. Validate input   │  │ 1. Validate input  │ │
│  │  2. Call Gemini      │  │  2. Create job ID    │  │ 2. Create job ID   │ │
│  │  3. Return image     │  │  3. Save to storage  │  │ 3. Save to storage │ │
│  │  4. Handle errors    │  │  4. Call AI Music    │  │ 4. Call fal.ai     │ │
│  │                      │  │  5. Return job URL   │  │ 5. Return job URL  │ │
│  └──────────┬───────────┘  └────────┬─────────────┘  └────────┬───────────┘ │
│             │                       │                         │              │
│  ┌──────────────────────┐  ┌────────┴─────────────┐  ┌──────────────────────┐ │
│  │  health.ts           │  │ generate-music-      │  │generate-video-status │ │
│  │                      │  │ status.ts            │  │.ts                   │ │
│  │ Check service health │  │                      │  │                      │ │
│  │ - Gemini status      │  │ 1. Validate job ID   │  │ 1. Validate job ID   │ │
│  │ - AI Music status    │  │ 2. Get from storage  │  │ 2. Get from storage  │ │
│  │ - fal.ai status      │  │ 3. Poll if needed    │  │ 3. Poll if needed    │ │
│  │                      │  │ 4. Return status     │  │ 4. Return status     │ │
│  │                      │  │ 5. Update storage    │  │ 5. Update storage    │ │
│  └──────────────────────┘  └──────────────────────┘  └──────────────────────┘ │
│                                                                               │
└───┬──────────────┬──────────────────────┬──────────────────────┬────────────┬─┘
    │              │                      │                      │            │
    ▼              ▼                      ▼                      ▼            ▼
┌─────────────┐┌──────────────┐  ┌──────────────────┐  ┌──────────────────┐┌──┐
│   Shared    ││  Validation  │  │   Error          │  │   Job Storage    ││..│
│  Utilities  ││  (Zod)       │  │   Handling       │  │   (Netlify Blobs)││  │
└─────────────┘└──────────────┘  └──────────────────┘  └──────────────────┘└──┘
    │              │                      │                      │
    └──────────────┴──────────────────────┴──────────────────────┘
                   │
       ┌───────────┴───────────┐
       ▼                       ▼
┌──────────────────────┐  ┌──────────────────────┐
│  External APIs       │  │ Persistent Storage   │
│                      │  │                      │
│  • Google Gemini     │  │ • Netlify Blobs      │
│  • AI Music API      │  │   (KV store)         │
│  • fal.ai            │  │                      │
│                      │  │ TTL: 24 hours        │
│                      │  │ Stores:              │
│                      │  │  - Job metadata      │
│                      │  │  - Status            │
│                      │  │  - Progress          │
│                      │  │  - Results/Errors    │
└──────────────────────┘  └──────────────────────┘
```

---

## Component Diagrams

### 1. Netlify Functions Architecture

```mermaid
graph LR
    Client["Client Request"]
    Router["Netlify Router"]
    ImageFn["generate-image<br/>(Sync Handler)"]
    MusicFn["generate-music<br/>(Async Handler)"]
    MusicStatusFn["generate-music/status<br/>(Polling Handler)"]
    VideoFn["generate-video<br/>(Async Handler)"]
    VideoStatusFn["generate-video/status<br/>(Polling Handler)"]
    HealthFn["health<br/>(Health Handler)"]

    Client -->|POST /api/generate-image| Router
    Client -->|POST /api/generate-music| Router
    Client -->|GET /api/generate-music/status/:id| Router
    Client -->|POST /api/generate-video| Router
    Client -->|GET /api/generate-video/status/:id| Router
    Client -->|GET /api/health| Router

    Router -->|synchronous| ImageFn
    Router -->|async job creation| MusicFn
    Router -->|async polling| MusicStatusFn
    Router -->|async job creation| VideoFn
    Router -->|async polling| VideoStatusFn
    Router -->|health check| HealthFn

    style ImageFn fill:#e1f5ff
    style MusicFn fill:#f3e5f5
    style MusicStatusFn fill:#f3e5f5
    style VideoFn fill:#f3e5f5
    style VideoStatusFn fill:#f3e5f5
    style HealthFn fill:#fff3e0
```

### 2. API Request Flow - Synchronous (Image Generation)

```mermaid
sequenceDiagram
    participant Client
    participant Handler as generate-image.ts
    participant Validation as Zod Validator
    participant Client as Gemini Client
    participant Gemini as Gemini API
    participant Response

    Client->>Handler: POST /api/generate-image<br/>{ prompt: "..." }
    Handler->>Handler: CORS preflight check
    Handler->>Validation: Validate request

    alt Validation fails
        Validation->>Response: Error (400)
        Response->>Client: ErrorResponse
    else Validation succeeds
        Validation-->>Handler: Valid request
        Handler->>Client: Initialize with API key
        Client->>Gemini: POST /generateImages<br/>{ prompt: "..." }

        alt API call fails
            Gemini-->>Client: Error response
            Client->>Handler: Throw ApiError
            Handler->>Response: Format error (5xx)
            Response->>Client: ErrorResponse
        else API call succeeds
            Gemini-->>Client: { image: "base64..." }
            Client-->>Handler: ImageGenerationResponse
            Handler->>Response: Format success (200)
            Response->>Client: ImageGenerationResponse<br/>{ image: "data:image/png;base64,..." }
        end
    end

    Note over Handler,Response: Total time: < 10 seconds
```

### 3. API Request Flow - Asynchronous (Music/Video with Polling)

```mermaid
sequenceDiagram
    participant Client
    participant Handler as generate-music.ts
    participant Storage as Netlify Blobs
    participant MusicAPI as AI Music API
    participant Poller as Client polling loop
    participant StatusHandler as status endpoint

    Client->>Handler: POST /api/generate-music<br/>{ mood: "epic", ... }
    Handler->>Handler: Validate request

    Handler->>Storage: createJob(jobId, 'music')<br/>status='pending'
    Storage-->>Handler: Job created

    Handler->>MusicAPI: POST /generate<br/>{ mood: "epic", ... }
    MusicAPI-->>Handler: { jobId: "external-id", status: "pending" }

    Handler->>Storage: updateJob(jobId)<br/>externalJobId, status='pending'
    Storage-->>Handler: Job updated

    Handler->>Client: JobCreatedResponse<br/>{ jobId, statusUrl, estimatedTime }

    Note over Client,StatusHandler: Client starts polling

    loop Polling (every 5 seconds)
        Poller->>StatusHandler: GET /api/generate-music/status/:jobId
        StatusHandler->>Storage: getJob(jobId)
        Storage-->>StatusHandler: StoredJob

        alt Job still processing
            StatusHandler->>MusicAPI: GET /status?jobId=external-id
            MusicAPI-->>StatusHandler: { status: "processing", progress: 45 }
            StatusHandler->>Storage: updateJob with progress
            Storage-->>StatusHandler: Updated
            StatusHandler->>Poller: JobStatusResponse<br/>{ status: "processing", progress: 45 }
            Poller->>Client: Update UI progress bar
        else Job completed
            StatusHandler->>Poller: JobStatusResponse<br/>{ status: "completed", result: {...} }
            Poller->>Client: Display result (music URL)
            Note over Poller: Stop polling
        else Job failed
            StatusHandler->>Poller: JobStatusResponse<br/>{ status: "failed", error: {...} }
            Poller->>Client: Display error
            Note over Poller: Stop polling
        end
    end
```

### 4. Job Storage Architecture

```mermaid
graph TB
    subgraph "Netlify Blobs Store"
        Store["ai-media-jobs<br/>(KV Store)"]
    end

    subgraph "Job Keys"
        Job1["job:550e8400-...<br/>Music Job"]
        Job2["job:f47ac10b-...<br/>Video Job"]
        Job3["job:a1e7a5c0-...<br/>Music Job"]
    end

    subgraph "Job Data Structure"
        JobData["StoredJob {<br/>  jobId: string<br/>  type: 'music'|'video'<br/>  status: JobStatus<br/>  progress: 0-100<br/>  externalJobId: string<br/>  result?: GenerationResult<br/>  error?: ErrorDetails<br/>  createdAt: ISO8601<br/>  updatedAt: ISO8601<br/>  requestData?: object<br/>}"]
    end

    subgraph "TTL Policy"
        TTL["24-hour automatic expiration<br/>JOB_TTL_SECONDS = 86400"]
    end

    Handler1["generate-music.ts<br/>createJob()"]
    Handler2["generate-music-status.ts<br/>getJob()"]
    Handler3["generate-music-status.ts<br/>updateJob()"]

    Handler1-->Store
    Handler2-->Store
    Handler3-->Store

    Store-->Job1
    Store-->Job2
    Store-->Job3

    Job1-->JobData
    Job2-->JobData

    JobData-->TTL

    style Store fill:#e8f5e9
    style TTL fill:#fff9c4
```

### 5. Shared Infrastructure Components

```mermaid
graph TB
    subgraph "Shared Utilities"
        Types["types.ts<br/>TypeScript types &<br/>validation helpers"]
        Utils["utils.ts<br/>Job ID generation<br/>CORS headers<br/>Response formatting"]
        Validation["validation.ts<br/>Zod schemas<br/>Request validation<br/>Error formatting"]
        Errors["errors.ts<br/>Error mapping<br/>Status codes<br/>Error factory"]
        Logger["logger.ts<br/>Structured logging<br/>Request/response tracking<br/>Performance metrics"]
        RateLimiter["rate-limiter.ts<br/>Per-IP rate limiting<br/>10 req/min threshold<br/>429 responses"]
    end

    subgraph "API Clients"
        BaseClient["base-client.ts<br/>Retry logic<br/>Timeout handling<br/>Error mapping"]
        GeminiClient["gemini.ts<br/>extends BaseClient<br/>Image generation<br/>Text prompts→PNG"]
        MusicClient["ai-music.ts<br/>extends BaseClient<br/>Music generation<br/>Job polling"]
        FalAiClient["fal-ai.ts<br/>extends BaseClient<br/>Video generation<br/>Queue system"]
    end

    subgraph "Storage"
        JobStore["job-store.ts<br/>createJob()<br/>getJob()<br/>updateJob()<br/>deleteJob()"]
    end

    Handlers["All Function<br/>Handlers"]

    Handlers-->Types
    Handlers-->Utils
    Handlers-->Validation
    Handlers-->Errors
    Handlers-->Logger
    Handlers-->RateLimiter
    Handlers-->BaseClient
    Handlers-->GeminiClient
    Handlers-->MusicClient
    Handlers-->FalAiClient
    Handlers-->JobStore

    style BaseClient fill:#f3e5f5
    style GeminiClient fill:#e3f2fd
    style MusicClient fill:#e8f5e9
    style FalAiClient fill:#fff3e0
```

### 6. External API Dependencies

```mermaid
graph LR
    subgraph "AI Media Generation API"
        Handlers["Netlify<br/>Functions"]
    end

    subgraph "Google Cloud"
        Gemini["Gemini API<br/>Image Generation<br/>Text→PNG/JPEG<br/>~3-8 seconds<br/>Cost: $0.001/image"]
    end

    subgraph "AI Music Platform"
        Music["AI Music API<br/>Music Generation<br/>Params→MP3/WAV<br/>~60-120 seconds<br/>Models: Suno/Producer/Nuro"]
    end

    subgraph "fal.ai"
        Video["fal.ai Video<br/>Video Generation<br/>Prompt→MP4<br/>~30-60 seconds<br/>Webhook support"]
    end

    Handlers -->|HTTP POST| Gemini
    Handlers -->|HTTP POST| Music
    Handlers -->|HTTP POST| Video

    Gemini -->|Image data| Handlers
    Music -->|Job ID, status| Handlers
    Video -->|Job ID, status| Handlers

    style Gemini fill:#e3f2fd
    style Music fill:#e8f5e9
    style Video fill:#fff3e0
```

---

## Data Flow Diagrams

### Synchronous Image Generation Flow

```mermaid
stateDiagram-v2
    [*] --> ValidateRequest: POST /api/generate-image
    ValidateRequest --> CheckPrompt: Prompt provided?
    CheckPrompt --> PromptError: No
    PromptError --> [*]
    CheckPrompt --> LengthCheck: Yes
    LengthCheck --> LengthError: <1 or >1000 chars
    LengthError --> [*]
    LengthCheck --> CallGemini: Valid (1-1000 chars)

    CallGemini --> GeminiConnect: Connect to API
    GeminiConnect --> GeminiRetry: Connection fails?
    GeminiRetry --> GeminiRetry2: Retry (max 3x)<br/>Exponential backoff
    GeminiRetry2 --> GeminiError: Max retries exceeded
    GeminiRetry --> GenerateImage: Retry successful
    GeminiConnect --> GenerateImage: Connected

    GenerateImage --> ImageGeneration: Generate image<br/>(3-8 seconds)
    ImageGeneration --> EncodeBase64: Encode to base64
    EncodeBase64 --> FormatResponse: Format with metadata
    FormatResponse --> ReturnImage: HTTP 200<br/>ImageGenerationResponse

    GeminiError --> ErrorResponse: HTTP 5xx<br/>ErrorResponse

    ReturnImage --> [*]
    ErrorResponse --> [*]
```

### Asynchronous Music Generation with Polling

```mermaid
stateDiagram-v2
    [*] --> MusicRequest: POST /api/generate-music
    MusicRequest --> ValidateMusicReq: Parse request
    ValidateMusicReq --> MusicError: Invalid (duration, mood, etc)
    MusicError --> ErrorResponse: HTTP 400
    ErrorResponse --> [*]

    ValidateMusicReq --> CreateJobId: Valid request
    CreateJobId --> CreateJobEntry: Generate UUID v4
    CreateJobEntry --> StorageCreate: Save to Netlify Blobs<br/>status='pending'
    StorageCreate --> StorageError: Storage fails
    StorageError --> ErrorResponse

    StorageCreate --> CallMusicAPI: Job created
    CallMusicAPI --> MusicAPICall: POST /generate<br/>with mood, style, etc
    MusicAPICall --> MusicAPIError: API error
    MusicAPIError --> UpdateJobFailed: Update job<br/>status='failed'
    UpdateJobFailed --> ReturnJobError: HTTP 5xx
    ReturnJobError --> [*]

    MusicAPICall --> MusicJobCreated: API returns jobId
    MusicJobCreated --> UpdateJobExternal: Update storage<br/>externalJobId,<br/>status='pending'
    UpdateJobExternal --> ReturnJobCreated: HTTP 202<br/>JobCreatedResponse<br/>with statusUrl
    ReturnJobCreated --> [*]

    Note right of MusicJobCreated
        Client now polls:
        GET /api/generate-music/status/:jobId
    End

    [*] --> PollStatus: Polling loop starts<br/>every 5 seconds
    PollStatus --> GetJobFromStorage: Retrieve job
    GetJobFromStorage --> JobNotFound: Job expired/missing
    JobNotFound --> ReturnJobNotFound: HTTP 404
    ReturnJobNotFound --> [*]

    GetJobFromStorage --> CheckJobStatus: Examine status
    CheckJobStatus --> StatusPending: status='pending'
    StatusPending --> PollMusicAPI: Check external API
    PollMusicAPI --> PendingResponse: Return status<br/>progress=0
    PendingResponse --> PollStatus

    CheckJobStatus --> StatusProcessing: status='processing'
    StatusProcessing --> PollMusicAPI
    PollMusicAPI --> ProcessingResponse: Return status<br/>progress=25-75
    ProcessingResponse --> PollStatus

    CheckJobStatus --> StatusCompleted: status='completed'
    StatusCompleted --> ReturnCompleted: HTTP 200<br/>result with<br/>music URL
    ReturnCompleted --> [*]

    CheckJobStatus --> StatusFailed: status='failed'
    StatusFailed --> ReturnFailed: HTTP 200<br/>error details
    ReturnFailed --> [*]
```

### Video Generation with Webhook Support

```mermaid
graph TB
    subgraph "Request Phase"
        Client1["Client"]
        Handler1["generate-video.ts"]
        Client1 -->|POST<br/>{ prompt, duration,<br/>webhookUrl?}| Handler1
    end

    subgraph "Job Creation Phase"
        Handler1 -->|Validate| Valid["Valid request"]
        Valid -->|Create UUID| JobId["Generate job ID"]
        JobId -->|Store| Storage1["Netlify Blobs<br/>status='pending'"]
    end

    subgraph "External API Phase"
        Storage1 -->|Initialize| FalAi["fal.ai Client"]
        FalAi -->|POST /submit| Queue["fal.ai Queue<br/>{ prompt, duration,<br/>webhook_url }"]
        Queue -->|Response| Response1["{ request_id,... }"]
        Response1 -->|Update job| Storage2["Netlify Blobs<br/>externalJobId,<br/>status='pending'"]
    end

    subgraph "Response Phase"
        Storage2 -->|Return| ReturnJob["HTTP 202<br/>JobCreatedResponse"]
        ReturnJob -->|{ jobId,<br/>statusUrl }| Client1
    end

    subgraph "Polling Phase"
        Client2["Client (optional)"]
        Client2 -->|GET /status/:id| StatusHandler["generate-video-status.ts"]
        StatusHandler -->|Get from<br/>storage| Storage3["Netlify Blobs"]
        Storage3 -->|Retrieve| JobData["StoredJob"]
        JobData -->|Check if<br/>terminal| Terminal{Completed or<br/>Failed?}
        Terminal -->|No| PollFal["Poll fal.ai<br/>GET /requests/:id"]
        PollFal -->|Status| UpdateJob["Update job<br/>progress"]
        UpdateJob -->|Save| Storage3
        UpdateJob -->|Return| StatusResp["JobStatusResponse"]
        StatusResp -->|Progress,<br/>status| Client2
        Terminal -->|Yes| FinalResp["Return final<br/>result or error"]
        FinalResp -->|URL or error| Client2
    end

    subgraph "Webhook Phase (Optional)"
        FalAi -->|POST<br/>completion| WebhookUrl["Client's<br/>webhookUrl"]
        WebhookUrl -->|Receives<br/>result| WebhookClient["Client"]
        WebhookClient -->|Gets result<br/>immediately| Complete["Process result"]
    end

    style JobId fill:#fff3e0
    style Queue fill:#fff3e0
    style StatusHandler fill:#f3e5f5
    style WebhookUrl fill:#e8f5e9
```

---

## Technology Stack

```
┌─────────────────────────────────────────────────────────────────┐
│                     DEPLOYMENT                                  │
├─────────────────────────────────────────────────────────────────┤
│ • Netlify (Serverless platform)                                 │
│ • GitHub (Source control & CI/CD)                               │
│ • Netlify Functions (Serverless compute)                         │
│ • Netlify Blobs (KV storage)                                     │
│ • Netlify Edge Network (Global CDN)                              │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                  BACKEND (Netlify Functions)                     │
├─────────────────────────────────────────────────────────────────┤
│ Language: TypeScript 5.x                                         │
│ Runtime: Node.js 18.x                                            │
│ Framework: Netlify Functions (serverless)                        │
│ Validation: Zod (runtime type validation)                        │
│ HTTP Client: Fetch API (native)                                  │
│ Logging: Structured JSON logging (console)                       │
│ Storage: Netlify Blobs (Redis-like KV)                           │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│               TESTING & DEVELOPMENT                              │
├─────────────────────────────────────────────────────────────────┤
│ • Vitest (Unit & integration tests)                              │
│ • Playwright (E2E tests)                                         │
│ • Netlify CLI (Local development)                                │
│ • TypeScript (Type safety)                                       │
│ • ESLint + Prettier (Code quality)                               │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│              EXTERNAL SERVICE INTEGRATIONS                       │
├─────────────────────────────────────────────────────────────────┤
│ • Google Gemini API (image generation)                           │
│   - HTTP REST API                                                │
│   - API key authentication                                       │
│   - Timeout: 30 seconds                                          │
│   - Retries: 3 with exponential backoff                          │
│                                                                  │
│ • AI Music API (music generation)                                │
│   - HTTP REST API                                                │
│   - Bearer token authentication                                  │
│   - Async job-based API                                          │
│   - Models: Suno, Producer, Nuro                                 │
│   - Timeout: 30 seconds (job creation)                           │
│   - Polling interval: 5 seconds (client-side)                    │
│                                                                  │
│ • fal.ai (video generation)                                      │
│   - HTTP REST API                                                │
│   - API key authentication                                       │
│   - Queue-based async API                                        │
│   - Webhook callback support                                     │
│   - Timeout: 30 seconds (job creation)                           │
│   - Polling interval: 10 seconds (client-side)                   │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                   FRONTEND (Testing UI)                          │
├─────────────────────────────────────────────────────────────────┤
│ • Vanilla HTML5                                                  │
│ • CSS3 (Tailwind CSS optional)                                   │
│ • JavaScript (Async/await, Fetch API)                            │
│ • Browser Storage: localStorage for API keys                     │
└─────────────────────────────────────────────────────────────────┘
```

---

## Integration Points

### 1. Google Gemini API Integration

```typescript
// netlify/functions/shared/clients/gemini.ts
class GeminiClient extends BaseClient {
  async generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResponse>
}

// Flow:
// 1. Initialize with API key
// 2. Create request payload
// 3. POST to https://api.gemini.google.com/v1/generateImages
// 4. Handle 30-second timeout
// 5. Retry up to 3 times on failure
// 6. Encode image to base64
// 7. Return ImageGenerationResponse
```

**Authentication:** API Key in header
**Endpoint:** `POST https://api.gemini.google.com/v1/generateImages`
**Request:** `{ prompt: string }`
**Response:** `{ image: base64, mimeType: string, generatedAt: ISO8601 }`
**Timeout:** 30 seconds
**Retries:** 3 (exponential backoff)

### 2. AI Music API Integration

```typescript
// netlify/functions/shared/clients/ai-music.ts
class AIMusicClient extends BaseClient {
  async generateMusic(request: MusicGenerationRequest): Promise<JobCreatedResponse>
  async getJobStatus(externalJobId: string): Promise<MusicJobStatus>
}

// Flow:
// 1. Initialize with Bearer token
// 2. Create request payload
// 3. POST to https://api.aimusic.com/v1/generate
// 4. Receive externalJobId
// 5. Client polls every 5 seconds: GET /v1/status?jobId=...
// 6. When complete, returns music URL
```

**Authentication:** Bearer token in Authorization header
**Endpoints:**
- `POST https://api.aimusic.com/v1/generate` - Create job
- `GET https://api.aimusic.com/v1/status?jobId=...` - Poll status

**Request:** `{ prompt?, mood?, style?, duration?, lyrics?, model, instrumental? }`
**Response:** `{ jobId: string, status: 'pending'|'processing'|'completed' }`
**Timeout:** 30 seconds (job creation), no timeout (polling)
**Polling:** Client-side every 5 seconds

### 3. fal.ai Integration

```typescript
// netlify/functions/shared/clients/fal-ai.ts
class FalAiClient extends BaseClient {
  async generateVideo(request: VideoGenerationRequest): Promise<JobCreatedResponse>
  async getJobStatus(externalJobId: string): Promise<VideoJobStatus>
  async getQueueStatus(queueId: string): Promise<QueueStatus>
}

// Flow:
// 1. Initialize with API key
// 2. Submit job to queue: POST /submit
// 3. Receive request_id
// 4. If webhookUrl provided: fal.ai calls webhook
// 5. If no webhook: Client polls every 10 seconds: GET /status/:id
// 6. When complete, returns video URL and metadata
```

**Authentication:** API Key in header
**Endpoints:**
- `POST https://queue.fal.ai/submit` - Submit job
- `GET https://queue.fal.ai/requests/:id/status` - Poll status
- (Webhook: `POST {webhookUrl}` - fal.ai calls your endpoint)

**Request:** `{ prompt: string, duration?: number, webhookUrl?: string }`
**Response:** `{ request_id: string, status: 'pending'|'in_progress'|'completed' }`
**Webhook Payload:** `{ request_id, status, result: { video: url, duration, ... } }`
**Timeout:** 30 seconds (job submission), no timeout (polling)
**Polling:** Client-side every 10 seconds

---

## Scaling Considerations

### 1. Horizontal Scaling

**Netlify Functions Scaling:**
- Automatically scales with request volume
- No cold start issues (< 50ms)
- Per-function concurrency limits vary by plan
- Region affinity for low latency

**Blob Storage Scaling:**
- Scales automatically with job volume
- No manual sharding needed
- 24-hour TTL prevents unbounded growth
- Eventual consistency model (strong consistency in API)

### 2. Rate Limiting

```typescript
// netlify/functions/shared/rate-limiter.ts
class RateLimiter {
  checkRateLimit(clientIp: string): boolean // 10 req/min per IP
}

// Implementation:
// 1. Extract client IP from request
// 2. Track requests in Netlify Blobs with 60-second TTL
// 3. Return 429 if > 10 requests in 60 seconds
// 4. Include Retry-After header
```

**Limit:** 10 requests per minute per client IP
**Response:** HTTP 429 with Retry-After header
**Storage:** Temporary in Netlify Blobs (60-second TTL)

### 3. Performance Optimization

**Image Generation (Synchronous):**
- Target: < 10 seconds end-to-end
- Bottleneck: Gemini API latency (3-8 seconds)
- Optimization: Parallel processing impossible (sync)
- Connection pooling: Handled by Netlify runtime

**Music Generation (Asynchronous):**
- Job creation: < 2 seconds
- Generation time: 60-120 seconds (external)
- Polling strategy: Exponential backoff (5, 10, 20 seconds)
- Optimization: Client-side polling reduces API calls

**Video Generation (Asynchronous):**
- Job creation: < 2 seconds
- Generation time: 30-60 seconds (external)
- Webhook support: Real-time notification option
- Optimization: Webhook eliminates polling overhead

### 4. Cost Optimization

```
Image Generation (Synchronous):
  - Per image cost: ~$0.001 (Gemini API)
  - Function invocation: ~$0.0000002
  - Storage: Negligible

Music Generation (Asynchronous):
  - Per job cost: ~$0.10 (AI Music API)
  - Function invocations: 2 (create + polls)
  - Storage: Minimal (< 1KB per job, 24h TTL)

Video Generation (Asynchronous):
  - Per job cost: ~$0.50-$1.00 (fal.ai)
  - Function invocations: 1-N (create + polls)
  - Storage: Minimal (< 1KB per job, 24h TTL)
  - Webhook: Saves polling API calls
```

### 5. Reliability & Error Handling

**Failure Scenarios:**

1. **API Timeout:**
   - Image: Retry 3x with backoff (30s timeout)
   - Music/Video: Mark job as pending, client retries

2. **Invalid Request:**
   - Caught by Zod validation
   - Return 400 immediately
   - No external API call

3. **Job Not Found:**
   - Job expired (24h TTL)
   - Return 404
   - Client should restart

4. **Storage Failure:**
   - Rare (Netlify Blobs is highly available)
   - Return 500 error
   - Client can retry (idempotent)

---

## Security Considerations

### 1. Authentication & Authorization

**API Keys:**
- Stored in `.env` file (never committed)
- Required environment variables:
  - `GEMINI_API_KEY`
  - `AI_MUSIC_API_KEY`
  - `FAL_AI_API_KEY`

**CORS:**
- Allowed origins: Configurable in `netlify.toml`
- Methods: POST (create), GET (status), OPTIONS (preflight)
- Headers: Content-Type, Accept

### 2. Input Validation

**Zod Schemas:**
```typescript
// All requests validated with Zod before processing
ImageGenerationRequest: { prompt: string(1-1000) }
MusicGenerationRequest: { duration: number(10-300), ... }
VideoGenerationRequest: { prompt: string(1-1000), webhookUrl?: URL }
```

### 3. Rate Limiting

- 10 requests per minute per client IP
- HTTP 429 response with Retry-After header
- Prevents abuse and DDoS

### 4. Data Privacy

- Images/music/videos stored in external APIs (fal.ai CDN)
- Job metadata stored in Netlify Blobs (encrypted)
- No persistent storage of generated media
- 24-hour automatic cleanup

---

## Monitoring & Observability

### 1. Structured Logging

```typescript
// All functions log structured JSON
logger.logRequest({ bodySize, hasBody })
logger.logResponse(statusCode, { duration, imageSize })
logger.logError(error, { errorCode, retryable })

// Logs include:
// - Timestamp
// - Request ID (implicit in Netlify)
// - Endpoint
// - Duration
// - Status code
// - Error details (if applicable)
```

**Log Aggregation:** Netlify Logs → Cloudflare/Datadog (optional)

### 2. Health Check Endpoint

```
GET /api/health
Response: {
  status: 'healthy' | 'degraded' | 'unhealthy',
  services: {
    gemini: { status, latency, lastChecked },
    aiMusic: { status, latency, lastChecked },
    falAi: { status, latency, lastChecked }
  }
}
```

### 3. Metrics to Track

- Request latency per endpoint
- Error rates per endpoint
- Job completion rates
- API client timeout/retry rates
- Storage operation latency
- Rate limit hits

---

## Future Enhancements

### 1. Advanced Features
- Batch image generation
- Video watermarking
- Music style transfer
- Real-time progress streaming (WebSockets)
- Payment integration (Stripe)

### 2. Scalability
- Job queue (Bull/BullMQ) for better control
- Redis caching for polling
- Edge functions for low latency
- Multi-region deployment

### 3. Developer Experience
- OpenAPI/Swagger UI
- SDK generation (JavaScript, Python, C#)
- Webhook signature verification
- Request/response logging UI

### 4. Operations
- Sentry/DataDog integration
- PagerDuty alerts
- Database migration system
- Admin dashboard

---

## Deployment

### Local Development

```bash
# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with API keys

# Start local server
netlify dev

# Run tests
npm test

# Run E2E tests
npx playwright test
```

### Staging Deployment

```bash
# Preview branch deployment
git push origin feature/branch
# Automatically creates preview deployment

# Test staging
curl https://deploy-preview-123--magic-words-api.netlify.app/api/health
```

### Production Deployment

```bash
# Merge to main branch
git merge feature/branch -m "..." --no-ff
git push origin main

# Automatic production deployment
# Available at: https://magic-words-api.netlify.app/

# Verify production
curl https://magic-words-api.netlify.app/api/health
```

---

## API Reference Summary

| Endpoint | Method | Sync/Async | Purpose |
|----------|--------|-----------|---------|
| `/api/generate-image` | POST | Sync | Generate image from text prompt |
| `/api/generate-music` | POST | Async | Create music generation job |
| `/api/generate-music/status/:jobId` | GET | - | Poll music generation status |
| `/api/generate-video` | POST | Async | Create video generation job |
| `/api/generate-video/status/:jobId` | GET | - | Poll video generation status |
| `/api/health` | GET | Sync | Check health of all services |

---

## Related Documentation

- [API Documentation](./API.md)
- [Specification](./SPEC.md)
- [Implementation Plan](./PLAN.md)
- [Quickstart Guide](./QUICKSTART.md)
