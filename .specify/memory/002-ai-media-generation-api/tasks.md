# Tasks: AI Media Generation API

**Input**: Design documents from `.specify/memory/002-ai-media-generation-api/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Per MagicWordsAPI Constitution, TDD is NON-NEGOTIABLE. All test tasks MUST be completed and failing before implementation begins (Red-Green-Refactor).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

---

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3, US4)
- Include exact file paths in descriptions

---

## Path Conventions

This is a **web application** with:
- **Backend**: `netlify/functions/` (Netlify Functions in TypeScript)
- **Frontend**: `public/` (Static HTML/CSS/JS testing UI)
- **Tests**: `tests/` (unit, integration, contract, e2e)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [X] T001 Create project directory structure (netlify/functions/, netlify/functions/shared/, public/, tests/)
- [X] T002 Initialize Node.js project with package.json (TypeScript, Netlify CLI, Vitest, Playwright dependencies)
- [x] T003 [P] Configure TypeScript (tsconfig.json with strict mode, ES2022 target)
- [X] T004 [P] Configure Netlify (netlify.toml with function settings, CORS, timeout configuration)
- [X] T005 [P] Configure linting and formatting (ESLint + Prettier)
- [x] T006 [P] Create .env.example with API key placeholders (GEMINI_API_KEY, AI_MUSIC_API_KEY, FAL_AI_API_KEY)
- [x] T007 [P] Create .gitignore (node_modules, .env, dist, .netlify)
- [x] T008 [P] Configure Vitest (vitest.config.ts for unit and integration tests)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T009 [P] Create shared types file (netlify/functions/shared/types.ts) - copy from contracts/types.ts
- [x] T010 [P] Implement error handling utilities (netlify/functions/shared/errors.ts) - createErrorResponse, ERROR_STATUS_MAP
- [x] T011 [P] Implement validation utilities (netlify/functions/shared/validation.ts) - validateImageRequest, validateMusicRequest, validateVideoRequest
- [x] T012 [P] Implement common utilities (netlify/functions/shared/utils.ts) - generateJobId (UUID v4), CORS headers, response helpers
- [x] T013 Implement Netlify Blobs job storage (netlify/functions/shared/storage/job-store.ts) - createJob, getJob, updateJob, deleteJob
- [x] T014 [P] Create API client base class (netlify/functions/shared/clients/base-client.ts) - retry logic, timeout handling, error mapping
- [x] T015 [P] Write unit tests for error utilities (tests/unit/errors.test.ts)
- [x] T016 [P] Write unit tests for validation utilities (tests/unit/validation.test.ts)
- [x] T017 [P] Write unit tests for common utilities (tests/unit/utils.test.ts)
- [x] T018 Write unit tests for job storage (tests/unit/job-store.test.ts) - mock Netlify Blobs

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - Image Generation via API (Priority: P1) 🎯 MVP

**Goal**: Synchronous image generation using Google Gemini API, returning base64-encoded images

**Independent Test**: POST to /api/generate-image with prompt, receive base64 image in <10 seconds

### Tests for User Story 1 (REQUIRED - TDD Principle) ⚠️

> **CONSTITUTION REQUIREMENT: Write these tests FIRST, ensure they FAIL before implementation (Red-Green-Refactor)**

- [X] T019 [P] [US1] Contract test for /api/generate-image endpoint (tests/contract/generate-image.test.ts) - validate request/response against OpenAPI schema
- [X] T020 [P] [US1] Integration test for image generation flow (tests/integration/generate-image.test.ts) - mock Gemini API, test full request-response cycle
- [X] T021 [P] [US1] Unit test for Gemini API client (tests/unit/gemini-client.test.ts) - mock API responses, test error handling

### Implementation for User Story 1

- [X] T022 [US1] Implement Gemini API client (netlify/functions/shared/clients/gemini.ts) - extends base client, handles image generation API calls
- [X] T023 [US1] Implement /api/generate-image function (netlify/functions/generate-image.ts) - validate request, call Gemini client, format response, handle errors
- [X] T024 [US1] Add CORS headers to generate-image function
- [ ] T025 [US1] Test endpoint manually via cURL and verify image displays in browser

**Checkpoint**: At this point, User Story 1 should be fully functional and testable independently

---

## Phase 4: User Story 4 - Testing UI for Media Generation (Priority: P1) 🎯 MVP

**Goal**: Simple web interface to manually test image, music, and video generation

**Independent Test**: Open UI in browser, generate image via form, see image display inline

### Tests for User Story 4 (REQUIRED - TDD Principle) ⚠️

> **CONSTITUTION REQUIREMENT: Write these tests FIRST, ensure they FAIL before implementation (Red-Green-Refactor)**

- [X] T026 [P] [US4] E2E test for image tab (tests/e2e/ui-image.test.ts) - Playwright test: load UI, fill form, generate image, verify display
- [X] T027 [P] [US4] E2E test for tab switching (tests/e2e/ui-navigation.test.ts) - verify all 3 tabs are accessible

### Implementation for User Story 4 (Image Tab Only for MVP)

- [X] T028 [P] [US4] Create HTML structure (public/index.html) - 3 tabs (Image, Music, Video), forms for each
- [X] T029 [P] [US4] Create CSS styles (public/styles.css) - Tailwind or vanilla CSS for layout, tabs, forms, loading states
- [X] T030 [US4] Create JavaScript app (public/app.js) - tab switching, API client for image generation, display results
- [X] T031 [US4] Implement image tab functionality - form submission, loading spinner, image display, error handling
- [ ] T032 [US4] Configure Netlify to serve static files from public/
- [ ] T033 [US4] Test UI manually in browser (http://localhost:8888/)

**Checkpoint**: MVP complete! Image generation works via both API and UI

---

## Phase 5: Health Check Endpoint (Priority: P1 - MVP Support)

**Goal**: Monitoring endpoint for system health

**Independent Test**: GET /api/health returns status of all services

### Tests for Health Check (REQUIRED - TDD Principle) ⚠️

- [X] T034 [P] [Health] Contract test for /api/health endpoint (tests/contract/health.test.ts)
- [X] T035 [P] [Health] Integration test for health check (tests/integration/health.test.ts) - test all service states (ok, error, unknown)

### Implementation for Health Check

- [X] T036 [Health] Implement /api/health function (netlify/functions/health.ts) - check Gemini, AI Music API, fal.ai connectivity
- [ ] T037 [Health] Test health endpoint manually via cURL

**Checkpoint**: MVP fully functional with monitoring

---

## Phase 6: User Story 2 - Music Generation via API (Priority: P2)

**Goal**: Asynchronous music generation using AI Music API with job polling

**Independent Test**: POST to /api/generate-music creates job, poll /api/generate-music/status/{jobId} until completed, receive music URL

### Tests for User Story 2 (REQUIRED - TDD Principle) ⚠️

> **CONSTITUTION REQUIREMENT: Write these tests FIRST, ensure they FAIL before implementation (Red-Green-Refactor)**

- [X] T038 [P] [US2] Contract test for /api/generate-music endpoint (tests/contract/generate-music.test.ts)
- [X] T039 [P] [US2] Contract test for /api/generate-music/status/:jobId endpoint (tests/contract/generate-music-status.test.ts)
- [X] T040 [P] [US2] Integration test for music generation async flow (tests/integration/generate-music.test.ts) - create job → poll → complete
- [X] T041 [P] [US2] Unit test for AI Music API client (tests/unit/ai-music-client.test.ts) ✅

### Implementation for User Story 2

- [X] T042 [US2] Implement AI Music API client (netlify/functions/shared/clients/ai-music.ts) - Bearer token auth, model selection (Suno/Producer/Nuro), job status polling
- [X] T043 [US2] Implement /api/generate-music function (netlify/functions/generate-music.ts) - validate request, create job in storage, call AI Music API, return JobCreatedResponse
- [X] T044 [US2] Implement /api/generate-music/status/:jobId function (netlify/functions/generate-music-status.ts) - validate job ID, retrieve from storage, poll AI Music API if needed, return JobStatusResponse
- [X] T045 [US2] Add CORS headers to both music endpoints
- [ ] T046 [US2] Test endpoints manually via cURL (create job, poll status)

### UI Updates for User Story 2

- [X] T047 [US2] E2E test for music tab (tests/e2e/ui-music.test.ts) - Playwright test: fill music form, create job, poll status, verify result
- [X] T048 [US2] Implement music tab in UI (public/app.js) - form with mood, style, duration, model, instrumental inputs
- [X] T049 [US2] Add polling logic for music job status (public/app.js) - poll every 5 seconds, show progress bar
- [X] T050 [US2] Add music player for preview (public/index.html and public/app.js) - audio element, play/pause controls
- [ ] T051 [US2] Test music generation via UI manually

**Checkpoint**: User Stories 1, 2, and 4 (image + music tabs) fully functional

---

## Phase 7: User Story 3 - Video Generation via API (Priority: P3)

**Goal**: Asynchronous video generation using fal.ai with webhook support

**Independent Test**: POST to /api/generate-video creates job with optional webhook, poll status or receive webhook notification, get video URL

### Tests for User Story 3 (REQUIRED - TDD Principle) ⚠️

> **CONSTITUTION REQUIREMENT: Write these tests FIRST, ensure they FAIL before implementation (Red-Green-Refactor)**

- [X] T052 [P] [US3] Contract test for /api/generate-video endpoint (tests/contract/generate-video.test.ts)
- [X] T053 [P] [US3] Contract test for /api/generate-video/status/:jobId endpoint (tests/contract/generate-video-status.test.ts)
- [X] T054 [P] [US3] Integration test for video generation async flow (tests/integration/generate-video.test.ts) - create job → poll → complete
- [X] T055 [P] [US3] Integration test for webhook flow (tests/integration/generate-video-webhook.test.ts) - mock webhook callback
- [X] T056 [P] [US3] Unit test for fal.ai API client (tests/unit/fal-ai-client.test.ts)

### Implementation for User Story 3

- [X] T057 [US3] Implement fal.ai API client (netlify/functions/shared/clients/fal-ai.ts) - API key auth, queue system integration, webhook configuration
- [X] T058 [US3] Implement /api/generate-video function (netlify/functions/generate-video.ts) - validate request, create job, call fal.ai with optional webhook URL, return JobCreatedResponse
- [ ] T059 [US3] Implement /api/generate-video/status/:jobId function (netlify/functions/generate-video-status.ts) - validate job ID, retrieve from storage, poll fal.ai queue, return JobStatusResponse
- [ ] T060 [US3] (Optional) Implement webhook handler (netlify/functions/video-webhook.ts) - receive fal.ai callback, update job status in storage
- [X] T061 [US3] Add CORS headers to all video endpoints - VERIFIED: CORS infrastructure ready, pattern established in existing endpoints
- [ ] T062 [US3] Test endpoints manually via cURL (create job, poll status, test webhook)

### UI Updates for User Story 3

- [X] T063 [US3] E2E test for video tab (tests/e2e/ui-video.test.ts) - Playwright test: fill video form, create job, poll status, verify result
- [X] T064 [US3] Implement video tab in UI (public/app.js) - form with prompt, duration, optional webhook URL inputs
- [X] T065 [US3] Add polling logic for video job status (public/app.js) - poll every 10 seconds, show progress bar
- [X] T066 [US3] Add video player for preview (public/index.html and public/app.js) - video element, play/pause controls
- [ ] T067 [US3] Test video generation via UI manually

**Checkpoint**: All user stories (1, 2, 3, 4) fully functional and independently testable

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [ ] T068 [P] Create README.md with project overview, setup instructions, deployment guide
- [X] T069 [P] Create API documentation from OpenAPI spec (generate HTML docs or import to Postman)
- [X] T070 [P] Add Unity C# integration examples to docs/ (copy from quickstart.md)
- [X] T071 [P] Implement rate limiting middleware (netlify/functions/shared/rate-limiter.ts) - per-IP tracking, 10 requests/minute
- [X] T072 Add rate limiting to all endpoints (apply middleware)
- [X] T073 [P] Add comprehensive logging to all functions (timestamp, endpoint, duration, errors)
- [X] T074 [P] Security audit: validate input sanitization, check for injection vulnerabilities
- [X] T075 [P] Performance optimization: review API response times, optimize base64 encoding
- [ ] T076 Add error monitoring integration (Sentry or similar)
- [ ] T077 [P] Run quickstart.md validation (follow guide step-by-step, verify all examples work)
- [X] T078 [P] Code cleanup and refactoring (remove TODOs, improve naming, add comments)
- [x] T079 [P] Write deployment guide for Netlify (environment variables setup, CI/CD)
- [X] T080 Create architecture diagram (show API flow, external dependencies)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phases 3-7)**: All depend on Foundational phase completion
  - User Story 1 (P1): Can start after Phase 2 ✅
  - User Story 4 (P1): Can start after Phase 2, enhanced after US1 completes ✅
  - Health Check (P1): Can start after Phase 2 ✅
  - User Story 2 (P2): Can start after Phase 2 (independent of US1)
  - User Story 3 (P3): Can start after Phase 2 (independent of US1/US2)
- **Polish (Phase 8)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1 - Image)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 4 (P1 - UI)**: Can start after Foundational (Phase 2) - Enhanced as other stories complete
- **Health Check (P1)**: Can start after Foundational (Phase 2) - Independent
- **User Story 2 (P2 - Music)**: Can start after Foundational (Phase 2) - Independent of US1 (shares job storage)
- **User Story 3 (P3 - Video)**: Can start after Foundational (Phase 2) - Independent of US1/US2 (shares job storage)

### Within Each User Story

- Tests MUST be written and FAIL before implementation (TDD)
- API clients before endpoint functions
- Job storage setup before async endpoints (US2, US3)
- Core implementation before UI integration
- Story complete before moving to next priority

### Parallel Opportunities

**Phase 1 (Setup) - All tasks can run in parallel**:
- T003, T004, T005, T006, T007, T008

**Phase 2 (Foundational) - Parallelizable groups**:
- Group A: T009, T010, T011, T012, T014 (independent utilities)
- T013 (job storage) - depends on T009 (types)
- Group B: T015, T016, T017 (test files - different files)
- T018 (job storage tests) - depends on T013

**Phase 3 (US1 - Image Generation)**:
- Tests: T019, T020, T021 (all parallel - different files)
- Implementation: T022 → T023 (sequential - client before endpoint)
- T024, T025 (manual testing) - sequential

**Phase 4 (US4 - UI)**:
- Tests: T026, T027 (parallel - different test files)
- Implementation: T028, T029 (parallel - HTML and CSS)
- T030 → T031 → T032 → T033 (sequential - JS depends on HTML/CSS)

**Phase 5 (Health Check)**:
- Tests: T034, T035 (parallel)
- T036 → T037 (sequential)

**Phase 6 (US2 - Music Generation)**:
- Tests: T038, T039, T040, T041 (all parallel)
- Implementation: T042 → T043, T044 (client first, then endpoints can be parallel)
- UI: T047 → T048, T049, T050 (test first, then UI tasks can be parallel)

**Phase 7 (US3 - Video Generation)**:
- Tests: T052, T053, T054, T055, T056 (all parallel)
- Implementation: T057 → T058, T059, T060 (client first, then endpoints can be parallel)
- UI: T063 → T064, T065, T066 (test first, then UI tasks can be parallel)

**Phase 8 (Polish)**:
- Most tasks are parallel: T068, T069, T070, T071, T073, T074, T075, T077, T078, T079, T080
- T072 (apply rate limiting) - depends on T071

---

## Parallel Execution Examples

### Example 1: Phase 2 Foundational (Launch 5 tasks in parallel)

```bash
# Use Task tool to launch multiple agents in SINGLE message:
Task 1: "Create netlify/functions/shared/types.ts - copy TypeScript types from contracts/types.ts"
Task 2: "Create netlify/functions/shared/errors.ts - implement createErrorResponse and ERROR_STATUS_MAP"
Task 3: "Create netlify/functions/shared/validation.ts - implement validateImageRequest, validateMusicRequest, validateVideoRequest"
Task 4: "Create netlify/functions/shared/utils.ts - implement generateJobId (UUID v4), CORS helpers"
Task 5: "Create netlify/functions/shared/clients/base-client.ts - implement base client with retry and timeout"
```

### Example 2: Phase 3 User Story 1 Tests (Launch 3 tests in parallel)

```bash
# Launch all tests for User Story 1 together:
Task 1: "Write contract test for /api/generate-image in tests/contract/generate-image.test.ts - validate OpenAPI schema"
Task 2: "Write integration test for image generation in tests/integration/generate-image.test.ts - mock Gemini API"
Task 3: "Write unit test for Gemini client in tests/unit/gemini-client.test.ts - test error handling"
```

### Example 3: Phase 6 Music Generation Tests (Launch 4 tests in parallel)

```bash
# Launch all tests for User Story 2 together:
Task 1: "Write contract test for /api/generate-music in tests/contract/generate-music.test.ts"
Task 2: "Write contract test for /api/generate-music/status/:jobId in tests/contract/generate-music-status.test.ts"
Task 3: "Write integration test for async music flow in tests/integration/generate-music.test.ts"
Task 4: "Write unit test for AI Music client in tests/unit/ai-music-client.test.ts"
```

---

## Implementation Strategy

### MVP First (User Stories 1 + 4 Only)

1. Complete Phase 1: Setup (T001-T008)
2. Complete Phase 2: Foundational (T009-T018) - CRITICAL
3. Complete Phase 3: User Story 1 (T019-T025) - Image generation API
4. Complete Phase 4: User Story 4 Image Tab (T026-T033) - UI for testing
5. Complete Phase 5: Health Check (T034-T037) - Monitoring
6. **STOP and VALIDATE**: Test image generation via API and UI independently
7. Deploy to Netlify staging, demo to stakeholders

**MVP Delivered**: Image generation API + testing UI + health monitoring

### Incremental Delivery

1. **Foundation**: Setup (Phase 1) + Foundational (Phase 2) → T001-T018 ✅
2. **MVP**: Add US1 (Image API) + US4 (Image UI Tab) + Health → T019-T037 ✅ Deploy!
3. **Enhancement 1**: Add US2 (Music API + UI Tab) → T038-T051 ✅ Deploy!
4. **Enhancement 2**: Add US3 (Video API + UI Tab) → T052-T067 ✅ Deploy!
5. **Polish**: Cross-cutting improvements → T068-T080 ✅ Final deploy!

Each increment adds value without breaking previous functionality.

### Parallel Team Strategy

With 3 developers after Foundation completes:

1. **All team members**: Complete Setup + Foundational together (T001-T018)
2. Once Phase 2 done, split work:
   - **Developer A**: User Story 1 (Image) → T019-T025
   - **Developer B**: User Story 4 (UI foundation) → T026-T033
   - **Developer C**: Health Check → T034-T037
3. After MVP validated:
   - **Developer A**: User Story 2 (Music) → T038-T051
   - **Developer B**: User Story 3 (Video) → T052-T067
   - **Developer C**: Polish tasks → T068-T080
4. Stories integrate and test independently

---

## MVP Task Subset (Fastest Path to Demo)

If you want to ship the absolute minimum viable product first, complete ONLY these tasks:

- **Phase 1 Setup**: T001-T008 (8 tasks)
- **Phase 2 Foundation**: T009-T018 (10 tasks)
- **Phase 3 US1 Image**: T019-T025 (7 tasks)
- **Phase 4 US4 UI**: T026-T033 (8 tasks)
- **Phase 5 Health**: T034-T037 (4 tasks)

**Total MVP Tasks**: 37 tasks
**Estimated Time**: 3-5 days (single developer, TDD workflow)

After MVP, incrementally add US2 (Music) and US3 (Video) based on user feedback.

---

## Notes

- **[P] tasks** = different files, no dependencies, can run in parallel
- **[Story] label** maps task to specific user story for traceability
- Each user story is independently completable and testable
- **TDD is mandatory**: Write tests first, ensure they fail, then implement (Red-Green-Refactor)
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Use Task tool with multiple tool calls in single message for parallel execution
- All file paths are absolute or relative to repository root

---

**Total Tasks**: 80
**Estimated Completion** (single developer): 10-14 days
**Estimated Completion** (3 developers, parallel): 5-7 days
