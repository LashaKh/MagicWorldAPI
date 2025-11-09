# Feature Specification: AI Media Generation API for Unity Game Bots

**Feature Branch**: `002-ai-media-generation-api`
**Created**: 2025-11-08
**Status**: Draft
**Input**: User description: "I am want to build api endpoints for my unify game, ai bots. i want build the image generation, music generation and video generation. for image generation i wnat to use gemini, for music generation i want to use @https://docs.aimusicapi.ai/, for video generation i want to use @https://docs.fal.ai/. i want ohost everything on the netlify so when game devs hook up those endpoints the ai bots they will be able to generate the imaage, musc and videos. so first of all i want you to coduct research how to properly set up thopse menetned api endpoints and build it. also i want to build the simple UI were i can test the media generation myself."

**Constitution Compliance**: This spec demonstrates adherence to MagicWordsAPI Constitution principles (Simplicity First, TDD, API Contracts, Incremental Delivery, Documentation as Code)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Image Generation via API (Priority: P1)

Game developers need to enable their Unity game AI bots to generate images on-demand using text prompts. This is the foundational capability that provides immediate value.

**Why this priority**: Image generation is the most straightforward to implement, has the clearest API contract, and provides immediate testable value. It serves as the foundation for understanding the API pattern that will be replicated for music and video.

**Independent Test**: Can be fully tested by sending a POST request to `/api/generate-image` with a text prompt and receiving a base64-encoded image in response. Delivers immediate visual confirmation of functionality.

**Acceptance Scenarios**:

1. **Given** a valid API endpoint is deployed, **When** a game developer sends a POST request with `{"prompt": "a magical forest"}`, **Then** the API returns a 200 response with a base64-encoded image
2. **Given** an invalid or missing prompt, **When** a request is sent, **Then** the API returns a 400 error with a descriptive error message
3. **Given** the Gemini API is unavailable, **When** a request is sent, **Then** the API returns a 503 error with retry guidance
4. **Given** a successful image generation, **When** the response is received, **Then** the image data includes the MIME type and can be decoded and displayed

---

### User Story 2 - Music Generation via API (Priority: P2)

Game developers need to enable their AI bots to generate background music or sound effects based on mood, style, or lyrical descriptions.

**Why this priority**: Music generation adds significant value to game experiences but is more complex than images due to longer processing times and multiple model options (Suno, Producer, Nuro).

**Independent Test**: Can be tested by sending a POST request to `/api/generate-music` with parameters like mood, style, and optional lyrics, and receiving a music file URL or data stream.

**Acceptance Scenarios**:

1. **Given** a valid API endpoint, **When** a request with `{"mood": "epic", "style": "orchestral", "duration": 30}` is sent, **Then** the API returns a job ID for async processing
2. **Given** a job ID from a music generation request, **When** the client polls `/api/generate-music/status/{jobId}`, **Then** the API returns the current status and progress percentage
3. **Given** a completed music generation job, **When** the status endpoint is called, **Then** the API returns a URL to download the generated music file
4. **Given** concurrent requests within plan limits, **When** multiple music generation requests are made, **Then** all are queued and processed according to plan concurrency limits

---

### User Story 3 - Video Generation via API (Priority: P3)

Game developers need to enable their AI bots to generate video content for cutscenes, cinematics, or dynamic storytelling elements.

**Why this priority**: Video generation is the most resource-intensive and complex, with longer processing times. It builds on the async pattern established by music generation.

**Independent Test**: Can be tested by sending a POST request to `/api/generate-video` with a text prompt, receiving a job ID, and polling for completion to receive a video file URL.

**Acceptance Scenarios**:

1. **Given** a valid API endpoint, **When** a request with `{"prompt": "a dragon flying over mountains", "duration": 5}` is sent, **Then** the API returns a job ID and webhook registration option
2. **Given** a video generation job in progress, **When** the status endpoint is polled, **Then** the API returns estimated time remaining and current processing stage
3. **Given** a completed video generation, **When** webhook is configured, **Then** the API sends a POST notification to the specified webhook URL
4. **Given** a failed video generation, **When** status is checked, **Then** the API returns error details and suggested remediation

---

### User Story 4 - Testing UI for Media Generation (Priority: P1)

Developers and administrators need a simple web interface to manually test image, music, and video generation before integrating into Unity games.

**Why this priority**: Critical for validation and debugging. Provides immediate feedback loop for testing API functionality without requiring Unity integration.

**Independent Test**: Can be tested by opening the web UI, entering prompts for each media type, and verifying that generated media displays correctly in the browser.

**Acceptance Scenarios**:

1. **Given** the UI is deployed, **When** a user visits the root URL, **Then** they see three tabs (Image, Music, Video) with input forms
2. **Given** a user enters an image prompt, **When** they click "Generate", **Then** the UI shows a loading state and displays the generated image inline
3. **Given** a music or video generation is in progress, **When** the UI polls for status, **Then** a progress bar shows completion percentage
4. **Given** generation fails, **When** an error occurs, **Then** the UI displays the error message with actionable guidance

---

### Edge Cases

- What happens when API keys are invalid or expired?
  - System returns 401 Unauthorized with instructions to check API configuration

- How does the system handle rate limiting from third-party APIs?
  - System implements exponential backoff and returns 429 Too Many Requests with retry-after headers

- What happens when generated content violates content policies?
  - System returns 422 Unprocessable Entity with content policy violation details

- How does the system handle extremely long prompts?
  - System validates prompt length and returns 400 Bad Request if exceeds API provider limits

- What happens if Netlify function timeout is reached during generation?
  - Long-running operations (music/video) use queue pattern; image generation completes within timeout or returns 504 Gateway Timeout

- How are API keys secured in the Netlify deployment?
  - All API keys stored as Netlify environment variables, never exposed in client code

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide a POST endpoint `/api/generate-image` that accepts a JSON payload with a text prompt and returns a base64-encoded image
- **FR-002**: System MUST integrate with Google Gemini API (gemini-2.5-flash-image model) for image generation
- **FR-003**: System MUST provide a POST endpoint `/api/generate-music` that accepts parameters for mood, style, duration, and optional lyrics
- **FR-004**: System MUST integrate with AI Music API (supporting Suno, Producer, and Nuro models) for music generation
- **FR-005**: System MUST provide a POST endpoint `/api/generate-video` that accepts a text prompt and duration parameter
- **FR-006**: System MUST integrate with fal.ai API for video generation
- **FR-007**: System MUST implement asynchronous job processing for music and video generation with status polling endpoints
- **FR-008**: System MUST validate all incoming requests and return appropriate HTTP status codes (400, 401, 422, 429, 500, 503, 504)
- **FR-009**: System MUST secure API keys using Netlify environment variables
- **FR-010**: System MUST provide a web UI accessible at the root path for testing media generation
- **FR-011**: System MUST log all API requests and errors for debugging and monitoring
- **FR-012**: System MUST implement CORS headers to allow Unity game clients to call endpoints
- **FR-013**: System MUST return consistent error response format: `{"error": "message", "code": "ERROR_CODE", "details": {}}`
- **FR-014**: Music generation endpoint MUST support selecting between Suno, Producer, and Nuro models via request parameter
- **FR-015**: Video generation endpoint MUST support optional webhook URL for completion notifications
- **FR-016**: System MUST implement request timeout handling with appropriate error responses
- **FR-017**: System MUST provide health check endpoint `/api/health` for monitoring

### Key Entities

- **GenerationRequest**: Represents a media generation request with fields: id (UUID), type (image|music|video), prompt, parameters (object), status (pending|processing|completed|failed), createdAt, completedAt, result (URL or base64 data)
- **ImageGenerationParams**: Prompt (string, required)
- **MusicGenerationParams**: Mood (string), style (string), duration (number in seconds), lyrics (string, optional), model (suno|producer|nuro), instrumental (boolean)
- **VideoGenerationParams**: Prompt (string, required), duration (number in seconds), webhookUrl (string, optional)
- **APIError**: Error code, message, details, timestamp

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Image generation completes in under 10 seconds for 95% of requests
- **SC-002**: Music generation initiates (returns job ID) in under 2 seconds for 100% of requests
- **SC-003**: Video generation initiates (returns job ID) in under 2 seconds for 100% of requests
- **SC-004**: System handles at least 10 concurrent image generation requests without errors
- **SC-005**: All API endpoints return responses within Netlify function timeout limits (10 seconds for synchronous, infinite for background)
- **SC-006**: Test UI successfully generates and displays all three media types without errors
- **SC-007**: API documentation is generated and accessible, covering all endpoints with example requests/responses
- **SC-008**: 100% of API errors include actionable error messages and appropriate HTTP status codes
- **SC-009**: System successfully deploys to Netlify with zero manual configuration steps beyond environment variables
- **SC-010**: Unity game developers can successfully integrate endpoints using provided API documentation within 15 minutes

## Technical Constraints

- **TC-001**: Must deploy as Netlify Functions (serverless)
- **TC-002**: Must use JavaScript/TypeScript (Netlify Functions runtime)
- **TC-003**: Image generation must complete synchronously (within Netlify function timeout)
- **TC-004**: Music and video generation must use asynchronous pattern due to processing time
- **TC-005**: Must implement client-side polling or webhooks for async job status
- **TC-006**: Must use environment variables for all API keys (GEMINI_API_KEY, AI_MUSIC_API_KEY, FAL_AI_API_KEY)

## API Contract Specification

### POST /api/generate-image

**Request:**
```json
{
  "prompt": "string (required, max 1000 chars)"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "image": "data:image/png;base64,iVBORw0KGgoAAAANS...",
  "mimeType": "image/png",
  "generatedAt": "2025-11-08T10:00:00Z"
}
```

**Error Response (400/500/503):**
```json
{
  "error": "Error message",
  "code": "INVALID_PROMPT | API_ERROR | SERVICE_UNAVAILABLE",
  "details": {}
}
```

### POST /api/generate-music

**Request:**
```json
{
  "mood": "string (optional)",
  "style": "string (optional)",
  "duration": "number (optional, seconds)",
  "lyrics": "string (optional)",
  "model": "suno | producer | nuro (optional, default: suno)",
  "instrumental": "boolean (optional, default: false)"
}
```

**Response (202 Accepted):**
```json
{
  "success": true,
  "jobId": "uuid",
  "statusUrl": "/api/generate-music/status/{jobId}",
  "estimatedTime": "60-120 seconds"
}
```

### GET /api/generate-music/status/:jobId

**Response (200 OK - Processing):**
```json
{
  "jobId": "uuid",
  "status": "processing",
  "progress": 45,
  "message": "Generating music..."
}
```

**Response (200 OK - Completed):**
```json
{
  "jobId": "uuid",
  "status": "completed",
  "progress": 100,
  "result": {
    "url": "https://cdn.example.com/music.mp3",
    "duration": 30,
    "format": "mp3"
  }
}
```

### POST /api/generate-video

**Request:**
```json
{
  "prompt": "string (required, max 1000 chars)",
  "duration": "number (optional, seconds, default: 5)",
  "webhookUrl": "string (optional, valid URL)"
}
```

**Response (202 Accepted):**
```json
{
  "success": true,
  "jobId": "uuid",
  "statusUrl": "/api/generate-video/status/{jobId}",
  "estimatedTime": "120-300 seconds"
}
```

### GET /api/generate-video/status/:jobId

**Response (200 OK - Completed):**
```json
{
  "jobId": "uuid",
  "status": "completed",
  "progress": 100,
  "result": {
    "url": "https://cdn.example.com/video.mp4",
    "duration": 5,
    "format": "mp4",
    "resolution": "1024x576"
  }
}
```

### GET /api/health

**Response (200 OK):**
```json
{
  "status": "healthy",
  "services": {
    "gemini": "ok",
    "aiMusic": "ok",
    "falAi": "ok"
  },
  "timestamp": "2025-11-08T10:00:00Z"
}
```

## Deployment Requirements

- **DR-001**: Create `netlify.toml` with function configuration
- **DR-002**: Set environment variables in Netlify dashboard: GEMINI_API_KEY, AI_MUSIC_API_KEY, FAL_AI_API_KEY
- **DR-003**: Configure CORS headers for Unity game client access
- **DR-004**: Set up build command to bundle functions and static UI
- **DR-005**: Configure function timeouts (10s for image, 26s max for others due to Netlify limits)

## Security Requirements

- **SR-001**: Never expose API keys in client-side code or responses
- **SR-002**: Validate and sanitize all user inputs to prevent injection attacks
- **SR-003**: Implement rate limiting per client IP to prevent abuse
- **SR-004**: Use HTTPS only for all communications
- **SR-005**: Implement input length limits to prevent DoS attacks
- **SR-006**: Log security events (invalid tokens, rate limit violations)

## Testing Strategy

- **TS-001**: Unit tests for each endpoint handler function
- **TS-002**: Integration tests for third-party API interactions (with mocks)
- **TS-003**: End-to-end tests for complete generation workflows
- **TS-004**: Load testing for concurrent request handling
- **TS-005**: Manual testing via web UI for visual verification
- **TS-006**: Error scenario testing (invalid inputs, API failures, timeouts)

## Documentation Requirements

- **DOC-001**: API documentation with OpenAPI/Swagger specification
- **DOC-002**: README with setup instructions for local development
- **DOC-003**: Deployment guide for Netlify
- **DOC-004**: Unity integration guide with C# code examples
- **DOC-005**: Inline code comments for complex logic
- **DOC-006**: Environment variable configuration guide

## Future Considerations (Out of Scope)

- User authentication and API key management
- Usage analytics and billing
- Content moderation and filtering
- Custom model training
- Batch generation capabilities
- Caching layer for repeated prompts
- CDN integration for generated media hosting
- WebSocket support for real-time generation updates
