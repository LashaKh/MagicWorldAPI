# Research: AI Media Generation API Integration

**Feature**: 002-ai-media-generation-api
**Research Date**: 2025-11-08
**Phase**: 0 (Pre-Implementation Research)

## Executive Summary

This research covers the technical feasibility and integration requirements for building three AI media generation endpoints (image, music, video) deployable on Netlify Functions. The APIs integrate with Google Gemini (images), AI Music API (music), and fal.ai (video).

**Key Finding**: All three integrations are feasible within Netlify's constraints, but music and video generation require asynchronous job processing due to execution times exceeding serverless function limits.

## API Provider Research

### 1. Google Gemini API (Image Generation)

**Model**: `gemini-2.5-flash-image`
**Endpoint**: `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`

**Authentication**:
- API Key passed as URL query parameter: `?key={apiKey}`
- No Bearer token required

**Request Format**:
```json
{
  "contents": [
    {
      "parts": [
        { "text": "user prompt here" },
        { "text": "Return the image as a base64 encoded string" }
      ]
    }
  ]
}
```

**Response Format**:
```json
{
  "candidates": [
    {
      "content": {
        "parts": [
          {
            "inlineData": {
              "data": "base64EncodedImageData",
              "mimeType": "image/png"
            }
          }
        ]
      }
    }
  ]
}
```

**Performance**:
- Typical response time: 3-8 seconds
- Well within Netlify's 30-second synchronous timeout
- Can be implemented as synchronous endpoint

**Rate Limits**: Not explicitly documented in basic tier; subject to Google Cloud quotas

**Error Handling**:
- 400: Invalid request format
- 401: Invalid API key
- 429: Rate limit exceeded
- 500: Server error

**Integration Complexity**: LOW
- Simple HTTP POST request
- Synchronous response
- Base64 image data can be returned directly

---

### 2. AI Music API (Music Generation)

**Base URL**: Not explicitly documented (requires API documentation access)
**Models**: Suno, Producer, Nuro

**Authentication**:
- Bearer Token authentication
- Header format: `Authorization: Bearer {token}`
- Token obtained from dashboard after subscription

**Generation Modes**:
1. **Custom Mode**: Specify lyrics, style, mood, duration
2. **Random Mode**: Minimal input for spontaneous generation

**Features**:
- Multi-language support
- Vocal and instrumental tracks
- Operations: create, cover, extend, replace section, stem
- No watermarks on output

**Rate Limiting** (by subscription tier):
- Free: 2 concurrent requests
- Starter: 10 concurrent requests
- Pro: 50 concurrent requests
- Custom: Unlimited

**Performance**:
- Generation time: 60-300 seconds (estimated based on AI music generation standards)
- Exceeds Netlify's 30-second synchronous timeout
- **REQUIRES ASYNCHRONOUS IMPLEMENTATION**

**Technical Requirements**:
- HTTPS only (HTTP requests fail)
- Bearer token authentication

**Integration Complexity**: MEDIUM
- Requires async job queue implementation
- Client must poll for completion or use webhooks
- Need external storage or job tracking system

**Missing Documentation**:
- Exact endpoint URLs
- Detailed request/response schemas
- Error codes
- Webhook configuration
- Will require API key to access full documentation

---

### 3. fal.ai API (Video Generation)

**Platform**: 600+ generative media models
**Example Model**: `fal-ai/wan/v2.2-a14b/text-to-video`

**Authentication**:
- API Key (optional but recommended for higher rate limits)
- Supports both key-based and GitHub authentication

**Interaction Patterns**:
1. **Synchronous**: `https://fal.run` - for quick operations
2. **Queue-based**: For operations exceeding several seconds (recommended for video)
3. **WebSocket**: Real-time streaming
4. **Webhooks**: Completion notifications

**Queue System Features**:
- Success/error rate tracking
- Latency metrics (p50, p75, p90)
- Status polling endpoints
- Webhook notifications

**Performance**:
- Video generation: 120-600 seconds (estimated)
- Far exceeds Netlify timeout
- **REQUIRES ASYNCHRONOUS IMPLEMENTATION**

**Webhook Support**:
- System sends POST notification when request completes
- Alternative to polling
- Reduces client-side complexity

**SDKs Available**:
- Python
- JavaScript
- Other languages

**Integration Complexity**: MEDIUM-HIGH
- Async queue system required
- Webhook endpoint setup needed
- Job state management
- Polling fallback implementation

**Missing Documentation**:
- Specific video generation endpoint URLs
- Detailed request parameters
- Response schema examples
- Error code documentation

---

## Netlify Functions Platform Analysis

### Capabilities

**Supported Languages**: TypeScript, JavaScript, Go
**Recommended**: TypeScript for type safety and better error handling

**Deployment**:
- Automatic deployment with site
- Version-controlled
- Immutable deployments
- Functions tab in Netlify UI for monitoring

**Configuration**:
- Default region: us-east-2 (AWS Lambda)
- Default memory: 1024 MB

### Timeout Constraints

**Critical for our implementation:**

| Function Type | Timeout | Our Use Case |
|---------------|---------|--------------|
| Synchronous | 30 seconds | ✅ Image generation |
| Synchronous | 30 seconds | ❌ Music generation |
| Synchronous | 30 seconds | ❌ Video generation |
| Background | 15 minutes | ✅ Music/video processing |

**Implication**: Image generation can be synchronous; music and video MUST use background functions or external queue systems.

### Payload Limits

| Type | Limit | Our Use Case |
|------|-------|--------------|
| Buffered sync | 6 MB | ✅ Image base64 response |
| Binary uploads | 4.5 MB | ✅ Prompt uploads |
| Streamed responses | 20 MB | ✅ Larger media files |
| Background | 256 KB | ⚠️ Job metadata only |

**Implication**: Generated media should be uploaded to external storage (CDN) and URLs returned, not raw file data.

### Environment Variables

- Configured via Netlify UI
- Accessible via `process.env.VARIABLE_NAME`
- Perfect for API keys (GEMINI_API_KEY, AI_MUSIC_API_KEY, FAL_AI_API_KEY)

### CORS Configuration

- Can be configured per-function
- Required for Unity game client access
- Headers must include:
  - `Access-Control-Allow-Origin`
  - `Access-Control-Allow-Methods`
  - `Access-Control-Allow-Headers`

---

## Architectural Decisions

### Decision 1: Image Generation (Synchronous)

**Choice**: Implement as synchronous Netlify Function

**Rationale**:
- Response time (3-8s) well within 30s timeout
- Simple request-response pattern
- No state management needed
- Immediate value to users

**Implementation**:
```
POST /api/generate-image
→ Netlify Function
→ Gemini API call
→ Return base64 image
```

### Decision 2: Music/Video Generation (Asynchronous)

**Choice**: Implement async pattern with job queue

**Rationale**:
- Generation times (60-600s) exceed Netlify limits
- Cannot use background functions (require external triggers)
- Need client polling or webhooks

**Options Evaluated**:

| Option | Pros | Cons | Selected |
|--------|------|------|----------|
| Background Functions | Long timeout (15min) | Require external trigger, can't be invoked directly | ❌ |
| External Queue (Redis) | Robust, scalable | Additional service cost/complexity | ❌ |
| In-Memory State | Simple, no external deps | Lost on function cold start | ❌ |
| External Storage (KV Store) | Persist across cold starts | Requires Netlify KV or similar | ✅ RECOMMENDED |
| Delegate to Provider Queue | Use fal.ai queue directly | Vendor lock-in | ✅ FOR VIDEO |

**Selected Architecture**:
- **Music**: Use AI Music API's native async if available; otherwise implement job tracking with Netlify KV or external lightweight database
- **Video**: Use fal.ai's built-in queue system with webhook callbacks
- Both return job IDs immediately (<2s)
- Status endpoints for polling
- Webhook support for notifications

### Decision 3: Job State Management

**Choice**: Use lightweight external state storage (Netlify Blobs or KV)

**Rationale**:
- Netlify Functions are stateless
- In-memory state lost on cold starts
- Need persistence for job status between polls

**Schema**:
```json
{
  "jobId": "uuid",
  "type": "music|video",
  "status": "pending|processing|completed|failed",
  "prompt": "original prompt",
  "result": "URL or data",
  "createdAt": "timestamp",
  "updatedAt": "timestamp",
  "error": "error message if failed"
}
```

### Decision 4: Result Delivery

**Choice**: Return URLs to generated media, not raw data

**Rationale**:
- Music/video files too large for function responses
- Leverage provider CDNs (AI Music API, fal.ai likely provide URLs)
- Faster response times
- Unity clients can download separately

**Exception**: Image generation returns base64 for simplicity (within 6MB limit)

---

## Technical Stack Recommendation

### Backend (Netlify Functions)
- **Language**: TypeScript
- **Runtime**: Node.js 18+ (Netlify default)
- **Framework**: Express.js-style routing or Netlify Function templates
- **Validation**: Zod or Joi for request validation
- **HTTP Client**: node-fetch or axios
- **State Storage**: Netlify Blobs (for job state)

### Frontend (Testing UI)
- **Framework**: Vanilla HTML/CSS/JavaScript (simplicity first) or React if needed
- **Build**: Vite (fast, modern)
- **Styling**: Tailwind CSS (rapid prototyping)
- **State**: Vanilla JS or React hooks
- **API Client**: Fetch API

### Development Tools
- **Testing**: Vitest (unit), Playwright (E2E)
- **Linting**: ESLint + Prettier
- **Type Checking**: TypeScript strict mode
- **CI/CD**: Netlify's built-in CI

---

## Implementation Phases

### Phase 1: Foundation (P1)
1. Set up Netlify Functions project structure
2. Configure environment variables
3. Implement health check endpoint
4. Set up CORS middleware
5. Create error handling utilities

### Phase 2: Image Generation (P1)
1. Implement `/api/generate-image` endpoint
2. Integrate with Gemini API
3. Write unit and integration tests
4. Deploy and validate

### Phase 3: Music Generation (P2)
1. Implement job creation endpoint `/api/generate-music`
2. Set up job state storage (Netlify Blobs)
3. Implement status polling endpoint
4. Integrate with AI Music API
5. Test async flow

### Phase 4: Video Generation (P3)
1. Implement job creation endpoint `/api/generate-video`
2. Leverage fal.ai queue system
3. Configure webhook endpoint for callbacks
4. Implement status polling fallback
5. Test async flow with webhooks

### Phase 5: Testing UI (P1)
1. Create simple HTML/CSS/JS interface
2. Three tabs: Image, Music, Video
3. Forms for input parameters
4. Progress indicators for async operations
5. Display generated media inline

---

## Risk Assessment

### High Risk
1. **AI Music API Documentation Gap**
   - **Risk**: Missing endpoint URLs and schemas
   - **Mitigation**: Acquire API key to access full documentation; contact support if needed
   - **Fallback**: Use alternative music API (e.g., Suno direct API if available)

2. **Netlify Function Cold Starts**
   - **Risk**: First request after idle period may timeout
   - **Mitigation**: Keep-alive ping, accept longer first-request times
   - **Impact**: Non-critical; subsequent requests fast

### Medium Risk
1. **Rate Limiting**
   - **Risk**: Free tier limits may impact testing
   - **Mitigation**: Document rate limits in UI; implement exponential backoff
   - **Fallback**: Upgrade to paid tier if necessary

2. **Job State Persistence**
   - **Risk**: Netlify Blobs may have limitations
   - **Mitigation**: Research Netlify Blobs capabilities; consider Netlify KV
   - **Fallback**: Use external lightweight DB (Upstash Redis)

### Low Risk
1. **CORS Configuration**
   - **Risk**: Unity clients blocked by CORS
   - **Mitigation**: Well-documented; straightforward implementation

2. **Image Size Limits**
   - **Risk**: Base64 images exceed 6MB response limit
   - **Mitigation**: Gemini images typically <2MB; monitor and optimize if needed

---

## Security Considerations

### API Key Management
- Store all keys in Netlify environment variables
- Never expose in client code or logs
- Rotate keys periodically

### Input Validation
- Validate prompt lengths (prevent DoS)
- Sanitize inputs (prevent injection)
- Implement rate limiting per IP

### Content Safety
- Leverage provider content filters (Gemini, AI Music API, fal.ai)
- Return policy violation errors to client
- Log inappropriate requests

### CORS Security
- Whitelist specific origins if possible (or use * for public API)
- Validate request headers
- Implement CSRF protection if needed

---

## Cost Estimation

### Third-Party API Costs
- **Google Gemini**: Varies by usage; typically $0.001-0.01 per image
- **AI Music API**: Subscription-based (Free/Starter/Pro)
  - Free: 2 concurrent, limited generations
  - Starter: ~$X/month (check pricing)
  - Pro: ~$XX/month
- **fal.ai**: Per-request pricing; varies by model
  - Estimated: $0.05-0.20 per video generation

### Netlify Costs
- **Functions**: 125K requests/month free; then $25/100K
- **Bandwidth**: 100GB/month free
- **Netlify Blobs**: Storage costs (minimal for job state)

**Estimated Monthly Cost** (moderate usage, 1000 generations):
- Images: $5-10
- Music: $20-50 (Starter plan)
- Video: $50-200
- Netlify: Free tier likely sufficient
- **Total**: $75-260/month

---

## Open Questions

1. **AI Music API**: Need access to full API documentation with exact endpoints
2. **State Storage**: Confirm Netlify Blobs suitability for job state (TTL, persistence)
3. **Webhook Endpoint**: Where to host webhook receiver? (Same Netlify Function or separate?)
4. **Unity Integration**: Do game devs need SDK, or raw HTTP examples sufficient?
5. **Authentication**: Do endpoints need API key auth, or open to public?

---

## Next Steps

1. Acquire AI Music API key and access full documentation
2. Create proof-of-concept for Gemini image generation endpoint
3. Test Netlify Blobs for job state management
4. Design data model for job tracking
5. Define API contracts for all endpoints
6. Create quickstart guide draft

---

## References

- Google Gemini API: https://ai.google.dev/docs
- AI Music API: https://docs.aimusicapi.ai/
- fal.ai: https://docs.fal.ai/
- Netlify Functions: https://docs.netlify.com/functions/overview/
- Netlify Blobs: https://docs.netlify.com/blobs/overview/
