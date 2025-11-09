# Implementation Plan: AI Media Generation API

**Branch**: `002-ai-media-generation-api` | **Date**: 2025-11-08 | **Spec**: [002-ai-media-generation-api.md](./002-ai-media-generation-api.md)
**Input**: Feature specification from `.specify/memory/002-ai-media-generation-api.md`

---

## Summary

Build serverless API endpoints for AI-powered image, music, and video generation, deployable on Netlify Functions for Unity game AI bots. The API integrates with Google Gemini (images), AI Music API (music), and fal.ai (video), providing both synchronous (image) and asynchronous (music/video) generation patterns with a testing UI for manual validation.

**Technical Approach**:
- TypeScript-based Netlify Functions
- Image generation: Synchronous (3-8s response time)
- Music/Video generation: Asynchronous job queue with polling and webhooks
- Job state persistence using Netlify Blobs
- Simple HTML/CSS/JS testing UI for manual testing

---

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 18+
**Primary Dependencies**:
- Netlify Functions (serverless runtime)
- Google Generative AI SDK (Gemini integration)
- node-fetch or axios (HTTP client for third-party APIs)
- uuid (job ID generation)
- Zod (runtime validation)

**Storage**: Netlify Blobs (key-value store for job state persistence)
**Testing**: Vitest (unit), Playwright (E2E), manual testing via web UI
**Target Platform**: Netlify Functions (AWS Lambda us-east-2)
**Project Type**: Web (backend API + frontend UI)

**Performance Goals**:
- Image generation: <10s (95th percentile)
- Job creation: <2s (100%)
- Status polling: <500ms (95th percentile)
- Support 10 concurrent image requests

**Constraints**:
- Netlify Function timeout: 30s synchronous, 15min background
- Response payload limit: 6MB (buffered), 20MB (streamed)
- Stateless functions (no in-memory state persistence)
- Must use environment variables for API keys

**Scale/Scope**:
- 3 media types (image, music, video)
- 6 API endpoints
- 1 testing UI with 3 tabs
- ~2000 LOC estimated

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Verify compliance with MagicWordsAPI Constitution (`.specify/memory/constitution.md`):

- [x] **Simplicity First**: Feature solves a documented, present-day need (Unity game AI bots need media generation)
- [x] **TDD Required**: Test plan included; tests will be written before implementation (see Testing Strategy)
- [x] **API Contracts**: All endpoints/interfaces have explicit schemas defined (see `contracts/openapi.yaml` and `contracts/types.ts`)
- [x] **Incremental Delivery**: Feature broken into independent, prioritized user stories (P1: Image + UI, P2: Music, P3: Video)
- [x] **Documentation**: README/API docs/quickstart planned (see `quickstart.md`, OpenAPI spec)

**Status**: ✅ PASSED - All constitution principles satisfied

---

## Project Structure

### Documentation (this feature)

```text
.specify/memory/002-ai-media-generation-api/
├── plan.md              # This file (/plan command output)
├── research.md          # Phase 0 output (API provider research)
├── data-model.md        # Phase 1 output (data structures)
├── quickstart.md        # Phase 1 output (getting started guide)
├── contracts/           # Phase 1 output (API contracts)
│   ├── openapi.yaml     # OpenAPI 3.0 specification
│   └── types.ts         # TypeScript type definitions
└── tasks.md             # Phase 2 output (/tasks command - NOT YET CREATED)
```

### Source Code (repository root)

```text
# Web application structure (backend + frontend)

netlify/
└── functions/           # Netlify Functions (TypeScript)
    ├── health.ts        # Health check endpoint
    ├── generate-image.ts         # Image generation (sync)
    ├── generate-music.ts         # Music job creation (async)
    ├── generate-music-status.ts  # Music status polling
    ├── generate-video.ts         # Video job creation (async)
    ├── generate-video-status.ts  # Video status polling
    └── shared/          # Shared utilities
        ├── clients/     # API client wrappers
        │   ├── gemini.ts
        │   ├── ai-music.ts
        │   └── fal-ai.ts
        ├── storage/     # Netlify Blobs interface
        │   └── job-store.ts
        ├── types.ts     # Shared types (from contracts/)
        ├── validation.ts # Request validation
        ├── errors.ts    # Error handling utilities
        └── utils.ts     # Common helpers

public/                  # Static frontend (testing UI)
├── index.html           # Main UI with 3 tabs
├── styles.css           # Tailwind CSS or vanilla CSS
└── app.js               # Client-side JavaScript

tests/
├── unit/                # Unit tests (Vitest)
│   ├── validation.test.ts
│   ├── clients.test.ts
│   └── job-store.test.ts
├── integration/         # Integration tests
│   ├── generate-image.test.ts
│   ├── generate-music.test.ts
│   └── generate-video.test.ts
└── e2e/                 # End-to-end tests (Playwright)
    └── ui.test.ts

netlify.toml             # Netlify configuration
package.json             # Dependencies and scripts
tsconfig.json            # TypeScript configuration
.env.example             # Example environment variables
README.md                # Project documentation
```

**Structure Decision**: Web application with backend (Netlify Functions) and frontend (static UI). This structure separates concerns clearly and aligns with Netlify's deployment model. Functions are in `netlify/functions/` per Netlify conventions, and the UI is served from `public/` as static files.

---

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No violations detected. All complexity is justified by functional requirements.

---

## Phase 0: Research (Completed)

**Status**: ✅ COMPLETED

**Deliverable**: `research.md`

**Key Findings**:
1. Google Gemini API supports synchronous image generation (3-8s response time)
2. AI Music API requires Bearer token auth, supports 3 models (Suno, Producer, Nuro)
3. fal.ai provides built-in queue system with webhook support for video generation
4. Netlify Functions have 30s sync timeout (sufficient for images, insufficient for music/video)
5. Asynchronous pattern required for music/video with external state storage
6. Netlify Blobs suitable for job state persistence

**Architectural Decisions**:
- Image generation: Synchronous endpoint (within timeout)
- Music/Video generation: Async job pattern with job IDs and polling
- Job state storage: Netlify Blobs (key-value, 24h TTL)
- Result delivery: Base64 for images, CDN URLs for music/video

---

## Phase 1: Design (Completed)

**Status**: ✅ COMPLETED

**Deliverables**:
- `data-model.md`: Complete data structures with TypeScript interfaces
- `contracts/openapi.yaml`: OpenAPI 3.0 specification for all endpoints
- `contracts/types.ts`: TypeScript type definitions and validation helpers
- `quickstart.md`: Getting started guide with examples

**Design Highlights**:
1. **Consistent Error Format**: All endpoints return standardized `ErrorResponse` with error codes, messages, and retry guidance
2. **Type Safety**: Full TypeScript types with validation helpers and type guards
3. **Job State Model**: `GenerationJob` entity tracks async operations with status, progress, and results
4. **API Contracts**: All request/response DTOs defined with validation rules
5. **Unity Integration**: C# examples provided for seamless game integration

---

## Phase 2: Implementation Breakdown

**Note**: Detailed tasks will be generated by the `/tasks` command. This section outlines the high-level implementation approach.

### Setup & Infrastructure (Phase 2.1)

**Priority**: P1 (Blocks all other work)

**Tasks**:
1. Initialize TypeScript project with Netlify Functions
2. Configure `netlify.toml` with function settings
3. Set up environment variables (`.env.example` and Netlify dashboard)
4. Install dependencies (TypeScript, Netlify CLI, Zod, uuid, etc.)
5. Configure TypeScript (`tsconfig.json`)
6. Set up testing framework (Vitest, Playwright)
7. Create shared utilities (error handling, CORS middleware)
8. Set up Netlify Blobs for job storage

**Success Criteria**:
- `netlify dev` runs without errors
- Health endpoint returns 200
- Environment variables loaded correctly

---

### User Story 1: Image Generation (P1 - MVP)

**Priority**: P1 (Core functionality)

**Tasks**:
1. **Write Tests First** (TDD):
   - Unit test: Validate image request (prompt length, format)
   - Unit test: Gemini API client mock
   - Integration test: Full image generation flow
   - Contract test: Response matches OpenAPI schema

2. **Implement Gemini API Client**:
   - Create `clients/gemini.ts` with error handling
   - Implement retry logic with exponential backoff
   - Handle API errors (400, 401, 429, 500, 503)
   - Extract base64 image from response

3. **Implement `/api/generate-image` Endpoint**:
   - Validate request using Zod schema
   - Call Gemini client
   - Format response as `ImageGenerationResponse`
   - Handle errors and return `ErrorResponse`
   - Add CORS headers

4. **Manual Testing**:
   - Test with various prompts via cURL
   - Verify base64 image displays in browser
   - Test error scenarios (invalid prompt, API failure)

**Success Criteria**:
- All unit/integration tests pass
- Image generation completes in <10s (95%)
- Error responses follow contract
- Images display correctly in HTML

---

### User Story 4: Testing UI (P1 - MVP)

**Priority**: P1 (Enables manual testing)

**Tasks**:
1. **Write E2E Tests First**:
   - Playwright test: Load UI, fill image form, generate image
   - Playwright test: Verify image displays inline
   - Playwright test: Error message shows for invalid input

2. **Build UI Foundation**:
   - Create `public/index.html` with tab structure
   - Add `public/styles.css` (Tailwind or vanilla)
   - Create `public/app.js` with tab switching

3. **Implement Image Tab**:
   - Form with prompt input and submit button
   - Display loading spinner during generation
   - Show generated image inline
   - Display error messages

4. **Deploy UI**:
   - Configure Netlify to serve static files from `public/`
   - Test in browser

**Success Criteria**:
- UI loads and displays 3 tabs
- Image generation works end-to-end via UI
- Loading states visible
- Errors display clearly

---

### User Story 2: Music Generation (P2 - Enhancement)

**Priority**: P2 (Enhances core value)

**Tasks**:
1. **Write Tests First** (TDD):
   - Unit test: Validate music request parameters
   - Unit test: AI Music API client mock
   - Unit test: Job creation and storage
   - Unit test: Job status retrieval
   - Integration test: Full async flow (create → poll → complete)

2. **Implement Job Storage**:
   - Create `storage/job-store.ts` using Netlify Blobs
   - Implement `createJob()`, `getJob()`, `updateJob()`
   - Add TTL cleanup logic (24 hours)

3. **Implement AI Music API Client**:
   - Create `clients/ai-music.ts`
   - Handle Bearer token authentication
   - Support model selection (Suno, Producer, Nuro)
   - Parse job status from API responses

4. **Implement `/api/generate-music` Endpoint**:
   - Validate request using Zod schema
   - Generate UUID for job
   - Create job in storage (status: pending)
   - Call AI Music API to start generation
   - Return `JobCreatedResponse`

5. **Implement `/api/generate-music/status/:jobId` Endpoint**:
   - Validate job ID format
   - Retrieve job from storage
   - If still processing, poll AI Music API
   - Update job status and progress
   - Return `JobStatusResponse`

6. **Update UI (Music Tab)**:
   - Form with mood, style, duration, model, instrumental inputs
   - Submit button creates job
   - Progress bar shows status polling
   - Display music URL when complete
   - Audio player for preview

**Success Criteria**:
- Job creation returns job ID in <2s
- Status endpoint reflects real-time progress
- Completed jobs provide downloadable music URL
- UI displays progress bar and plays music

---

### User Story 3: Video Generation (P3 - Additional Value)

**Priority**: P3 (Further enhancement)

**Tasks**:
1. **Write Tests First** (TDD):
   - Unit test: Validate video request parameters
   - Unit test: fal.ai API client mock
   - Unit test: Webhook payload handling
   - Integration test: Async flow with webhook

2. **Implement fal.ai API Client**:
   - Create `clients/fal-ai.ts`
   - Handle API key authentication
   - Use fal.ai's queue system
   - Configure webhook URL for callbacks

3. **Implement `/api/generate-video` Endpoint**:
   - Validate request using Zod schema
   - Generate UUID for job
   - Create job in storage (status: pending)
   - Call fal.ai API with webhook URL
   - Return `JobCreatedResponse`

4. **Implement Webhook Handler** (Optional):
   - Create `/api/video-webhook` endpoint
   - Validate webhook signature (if supported)
   - Update job status in storage
   - Handle completion and failure notifications

5. **Implement `/api/generate-video/status/:jobId` Endpoint**:
   - Similar to music status endpoint
   - Poll fal.ai queue if webhook not used
   - Return `JobStatusResponse`

6. **Update UI (Video Tab)**:
   - Form with prompt, duration, optional webhook URL
   - Submit button creates job
   - Progress bar shows polling status
   - Display video URL when complete
   - Video player for preview

**Success Criteria**:
- Job creation returns job ID in <2s
- Webhook notifications update job status correctly
- Completed jobs provide downloadable video URL
- UI displays progress and plays video

---

## Testing Strategy

### Unit Tests (Vitest)

**Coverage Target**: ≥80% for new code

**Test Files**:
- `validation.test.ts`: Test all Zod schemas and validation helpers
- `clients/gemini.test.ts`: Mock Gemini API responses
- `clients/ai-music.test.ts`: Mock AI Music API responses
- `clients/fal-ai.test.ts`: Mock fal.ai API responses
- `storage/job-store.test.ts`: Test job CRUD operations
- `errors.test.ts`: Test error formatting and status code mapping

**Approach**:
- Mock all external API calls
- Test both success and error paths
- Validate type guards and validation functions

### Integration Tests

**Test Files**:
- `generate-image.test.ts`: Full image generation flow (with mocked Gemini API)
- `generate-music.test.ts`: Async music flow (create → poll → complete)
- `generate-video.test.ts`: Async video flow with webhook

**Approach**:
- Use Netlify Dev server or test harness
- Mock external APIs but test real function logic
- Validate request/response contracts

### Contract Tests

**Tool**: OpenAPI validator or similar

**Validation**:
- All responses match OpenAPI schema
- Error responses follow standardized format
- Type definitions match OpenAPI spec

### End-to-End Tests (Playwright)

**Test Files**:
- `ui.test.ts`: Test UI interactions (tab switching, form submission, result display)

**Scenarios**:
- Generate image via UI and verify display
- Create music job and poll until complete
- Handle errors gracefully

### Manual Testing Checklist

- [ ] Test all endpoints via cURL or Postman
- [ ] Verify images display in HTML
- [ ] Test music generation with different models
- [ ] Test video generation with webhook
- [ ] Verify error messages are user-friendly
- [ ] Test rate limiting behavior
- [ ] Test CORS headers for Unity integration

---

## Deployment Plan

### Local Development

1. Set up `.env` file with API keys
2. Run `netlify dev` to start local server
3. Access UI at `http://localhost:8888/`
4. Test endpoints via cURL or UI

### Staging Deployment

1. Push code to feature branch
2. Netlify automatically creates deploy preview
3. Set environment variables in Netlify UI for preview
4. Test all endpoints in preview environment
5. Run E2E tests against preview URL

### Production Deployment

1. Merge feature branch to `main`
2. Netlify automatically deploys to production
3. Verify environment variables in production
4. Smoke test all endpoints
5. Monitor function logs for errors

### Rollback Plan

- Netlify maintains all previous deployments
- Rollback via Netlify UI (1 click)
- If data model changes, may need migration script

---

## Monitoring & Observability

### Metrics to Track

- **Function Invocations**: Count per endpoint
- **Error Rate**: Percentage of 5xx responses
- **Latency**: p50, p95, p99 for each endpoint
- **API Costs**: Track Gemini, AI Music API, fal.ai usage

### Logging

- Log all API requests (timestamp, endpoint, params)
- Log all errors with stack traces
- Log external API response times
- Redact API keys from logs

### Alerts

- Alert on error rate >5%
- Alert on p95 latency >10s for image generation
- Alert on function timeout errors

---

## Security Considerations

### API Key Protection

- Store all API keys in Netlify environment variables
- Never log API keys
- Use separate keys for development/production

### Input Validation

- Validate all inputs using Zod schemas
- Sanitize prompts to prevent injection attacks
- Enforce length limits to prevent DoS

### Rate Limiting

- Implement per-IP rate limiting (10 requests/minute)
- Return 429 with `retry-after` header
- Log rate limit violations

### CORS Configuration

- Allow all origins (`*`) for public API
- Or whitelist specific Unity game domains
- Include `Access-Control-Allow-Methods` and `Access-Control-Allow-Headers`

### Content Safety

- Rely on provider content filters (Gemini, AI Music API, fal.ai)
- Return 422 for content policy violations
- Log inappropriate prompts for review

---

## Cost Estimation

### Third-Party APIs (per 1000 requests)

- **Google Gemini**: ~$5-10 (varies by usage)
- **AI Music API**: Subscription-based ($20-50/month for Starter)
- **fal.ai**: ~$50-200 (varies by video length)

### Netlify Costs

- **Functions**: 125K invocations/month free; $25/100K after
- **Bandwidth**: 100GB/month free
- **Netlify Blobs**: Minimal for job state storage

**Estimated Total**: $75-260/month for moderate usage (1000 generations/month)

---

## Open Questions & Risks

### Open Questions

1. **AI Music API Documentation**: Need full API docs with exact endpoints → **Action**: Acquire API key and access docs
2. **State Storage**: Confirm Netlify Blobs suitability for job state → **Action**: Test Blobs API during implementation
3. **Webhook Security**: Does fal.ai support webhook signature verification? → **Action**: Research fal.ai webhook docs
4. **Unity SDK**: Should we provide a Unity package or just HTTP examples? → **Action**: Defer to P3; provide examples for now

### Risks & Mitigation

| Risk | Impact | Likelihood | Mitigation |
|------|--------|-----------|------------|
| AI Music API docs unavailable | High | Medium | Use alternative music API (e.g., Suno direct) |
| Netlify timeout for images | Medium | Low | Optimize request; accept longer timeouts |
| Cold start latency | Low | Medium | Accept as Netlify limitation; keep-alive ping |
| Rate limit exceeded | Medium | Medium | Implement exponential backoff; upgrade API tier |
| Job state lost (Blobs) | High | Low | Test Blobs reliability; fallback to Upstash Redis |

---

## Success Criteria

### Technical Success

- [ ] All unit tests pass with ≥80% coverage
- [ ] All integration tests pass
- [ ] E2E tests pass for UI workflows
- [ ] Image generation completes in <10s (95%)
- [ ] Job creation completes in <2s (100%)
- [ ] API contracts validated (OpenAPI conformance)

### User Success

- [ ] Unity developers can integrate endpoints in <15 minutes using quickstart
- [ ] Testing UI allows manual verification of all three media types
- [ ] Error messages are actionable and user-friendly
- [ ] Generated media displays/plays correctly in Unity

### Business Success

- [ ] API deployed to Netlify production
- [ ] Monitoring and logging in place
- [ ] Documentation complete (README, quickstart, OpenAPI spec)
- [ ] Cost estimation validated against actual usage

---

## Next Steps

1. ✅ **Specify**: Feature spec created
2. ✅ **Plan**: This implementation plan completed
3. 🔲 **Tasks**: Run `/tasks` command to generate detailed task breakdown
4. 🔲 **Implement**: Execute TDD workflow, story by story (P1 → P2 → P3)
5. 🔲 **Review**: Code review with constitution compliance check
6. 🔲 **Deploy**: Incremental deployment per user story

---

## Progress Tracking

| Phase | Status | Deliverables | Completed |
|-------|--------|--------------|-----------|
| Phase 0: Research | ✅ Complete | `research.md` | 2025-11-08 |
| Phase 1: Design | ✅ Complete | `data-model.md`, `contracts/`, `quickstart.md` | 2025-11-08 |
| Phase 2: Tasks | 🔲 Pending | `tasks.md` | - |
| Phase 3: Implementation | 🔲 Pending | Source code, tests | - |
| Phase 4: Testing | 🔲 Pending | Test reports | - |
| Phase 5: Deployment | 🔲 Pending | Production URL | - |

---

**Plan Status**: ✅ COMPLETE

**Ready for**: `/tasks` command execution
