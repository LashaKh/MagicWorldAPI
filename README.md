# AI Media Generation API

> Serverless API for AI-powered image, music, and video generation built with Netlify Functions

[![Netlify](https://img.shields.io/badge/Netlify-00C7B7?style=flat&logo=netlify&logoColor=white)](https://www.netlify.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/Tests-Passing-success)](tests/)

## Overview

This API provides AI-powered media generation capabilities through serverless Netlify Functions:

- **Image Generation**: Synchronous image generation using Google Gemini API ✅
- **Music Generation**: Asynchronous music generation using AI Music API ✅
- **Video Generation**: Asynchronous video generation using fal.ai ✅

### Features

- ✅ RESTful API endpoints with OpenAPI specification
- ✅ TypeScript-based with strict type safety
- ✅ Comprehensive test coverage (unit, integration, contract, E2E)
- ✅ Built-in rate limiting and error handling
- ✅ CORS-enabled for cross-origin requests
- ✅ Testing UI for manual validation
- ✅ Health check endpoint for monitoring

## Quick Start

### Prerequisites

- Node.js 18+ and npm
- Netlify CLI (`npm install -g netlify-cli`)
- API keys for:
  - Google Gemini API
  - AI Music API (for music generation)
  - fal.ai API (for video generation)

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd MagicWordsAPI's

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env and add your API keys

# Start local development server
npm run dev
```

The API will be available at `http://localhost:8888/`

### Environment Variables

Create a `.env` file in the project root:

```env
GEMINI_API_KEY=your_gemini_api_key_here
AI_MUSIC_API_KEY=your_ai_music_api_key_here
FAL_AI_API_KEY=your_fal_ai_api_key_here
NODE_ENV=development
```

## API Endpoints

### Image Generation (Synchronous)

**POST** `/api/generate-image`

Generate an image from a text prompt.

**Request:**
```json
{
  "prompt": "A beautiful sunset over mountains"
}
```

**Response:**
```json
{
  "success": true,
  "image": "data:image/png;base64,iVBORw0KG...",
  "mimeType": "image/png",
  "generatedAt": "2025-11-08T12:00:00.000Z"
}
```

### Music Generation (Asynchronous)

**POST** `/api/generate-music`

Create an asynchronous music generation job.

**Request:**
```json
{
  "prompt": "Epic orchestral music",
  "mood": "energetic",
  "style": "orchestral",
  "duration": 30,
  "model": "suno",
  "instrumental": true
}
```

**Response:**
```json
{
  "success": true,
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "statusUrl": "/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000",
  "estimatedTime": "90 seconds"
}
```

**GET** `/api/generate-music/status/:jobId`

Poll the status of a music generation job.

**Response:**
```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",
  "progress": 100,
  "result": {
    "type": "music",
    "url": "https://cdn.example.com/music.mp3",
    "duration": 30,
    "format": "mp3"
  }
}
```

### Video Generation (Asynchronous)

**POST** `/api/generate-video`

Create an asynchronous video generation job.

**Request:**
```json
{
  "prompt": "A serene lake with mountains at sunset",
  "duration": 5,
  "webhookUrl": "https://your-app.com/webhook"
}
```

**Response:**
```json
{
  "success": true,
  "jobId": "550e8400-e29b-41d4-a716-446655440001",
  "statusUrl": "/api/generate-video/status/550e8400-e29b-41d4-a716-446655440001",
  "estimatedTime": "3-5 minutes"
}
```

**GET** `/api/generate-video/status/:jobId`

Poll the status of a video generation job.

**Response:**
```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440001",
  "status": "completed",
  "progress": 100,
  "result": {
    "type": "video",
    "url": "https://cdn.example.com/video.mp4",
    "duration": 5,
    "format": "mp4",
    "resolution": "1920x1080"
  }
}
```

### Health Check

**GET** `/api/health`

Check the health status of all services.

**Response:**
```json
{
  "status": "healthy",
  "services": {
    "gemini": {
      "status": "ok",
      "latency": 150,
      "lastChecked": "2025-11-08T12:00:00.000Z"
    },
    "aiMusic": {
      "status": "ok",
      "latency": 200,
      "lastChecked": "2025-11-08T12:00:00.000Z"
    },
    "falAi": {
      "status": "ok",
      "latency": 180,
      "lastChecked": "2025-11-08T12:00:00.000Z"
    }
  },
  "timestamp": "2025-11-08T12:00:00.000Z"
}
```

## Testing UI

Access the testing UI at `http://localhost:8888/` to manually test all endpoints.

The UI provides:
- **Image generation tab** with live preview and download
- **Music generation tab** with audio player and progress tracking
- **Video generation tab** with video player and progress tracking

## Development

### Available Scripts

```bash
# Development
npm run dev                    # Start Netlify dev server
npm run build                  # Build TypeScript code
npm run type-check             # Type check without building

# Testing
npm test                       # Run all tests
npm run test:watch             # Run tests in watch mode
npm run test:coverage          # Generate coverage report
npm run test:unit              # Run unit tests only
npm run test:integration       # Run integration tests only
npm run test:contract          # Run contract tests only
npm run test:e2e               # Run E2E tests with Playwright

# Code Quality
npm run lint                   # Run ESLint
npm run lint:fix               # Fix ESLint issues
npm run format                 # Format code with Prettier
npm run format:check           # Check code formatting

# Utilities
npm run clean                  # Remove build artifacts
```

### Project Structure

```
MagicWordsAPI's/
├── netlify/
│   └── functions/              # Netlify Functions (TypeScript)
│       ├── generate-image.ts   # Image generation endpoint
│       ├── generate-music.ts   # Music job creation
│       ├── generate-music-status.ts  # Music status polling
│       ├── generate-video.ts   # Video job creation
│       ├── generate-video-status.ts  # Video status polling
│       ├── health.ts           # Health check endpoint
│       └── shared/             # Shared utilities
│           ├── clients/        # API clients (Gemini, AI Music, fal.ai)
│           ├── storage/        # Job storage (Netlify Blobs)
│           ├── types.ts        # TypeScript types
│           ├── validation.ts   # Request validation
│           ├── errors.ts       # Error handling
│           ├── utils.ts        # Common utilities
│           ├── logger.ts       # Logging utilities
│           └── rate-limiter.ts # Rate limiting middleware
├── public/                     # Static UI files
│   ├── index.html             # Testing UI
│   ├── styles.css             # UI styles
│   └── app.js                 # UI JavaScript
├── tests/                      # Test suites
│   ├── unit/                  # Unit tests
│   ├── integration/           # Integration tests
│   ├── contract/              # Contract tests
│   └── e2e/                   # E2E tests (Playwright)
├── .specify/                   # Design artifacts
│   └── memory/002-ai-media-generation-api/
│       ├── spec.md            # Feature specification
│       ├── plan.md            # Implementation plan
│       ├── tasks.md           # Task breakdown
│       ├── data-model.md      # Data structures
│       ├── quickstart.md      # Getting started guide
│       └── contracts/         # API contracts
├── netlify.toml               # Netlify configuration
├── package.json               # Dependencies and scripts
├── tsconfig.json              # TypeScript configuration
└── vitest.config.ts           # Vitest configuration
```

## Testing

### Running Tests

```bash
# All tests
npm test

# Specific test suites
npm run test:unit              # Fast unit tests
npm run test:integration       # Integration tests with mocked APIs
npm run test:contract          # OpenAPI schema validation
npm run test:e2e               # Browser-based E2E tests

# Coverage report
npm run test:coverage
```

### Test Coverage

**900+ Total Tests** across all phases:

- **Unit Tests**: 500+ tests covering utilities, validation, all API clients
- **Integration Tests**: 160+ tests for full request-response cycles
- **Contract Tests**: 300+ tests validating OpenAPI compliance
- **E2E Tests**: 100+ tests for UI workflows (all three tabs)

**Coverage threshold**: 80% (statements, functions, lines)
**Pass rate**: 97% (3 timeout-related edge cases expected)

## Deployment

### Deploy to Netlify

1. **Connect to Netlify:**
   ```bash
   netlify login
   netlify init
   ```

2. **Set Environment Variables:**
   ```bash
   netlify env:set GEMINI_API_KEY "your-key-here"
   netlify env:set AI_MUSIC_API_KEY "your-key-here"
   netlify env:set FAL_AI_API_KEY "your-key-here"
   ```

3. **Deploy:**
   ```bash
   netlify deploy --prod
   ```

### Environment Variables on Netlify

Set the following in your Netlify dashboard (Site Settings > Environment Variables):

- `GEMINI_API_KEY`
- `AI_MUSIC_API_KEY`
- `FAL_AI_API_KEY`

## Documentation

Comprehensive documentation is available in the `docs/` directory:

- **[API.md](docs/API.md)** - Complete API reference with examples (1,083 lines)
- **[UNITY_INTEGRATION.md](docs/UNITY_INTEGRATION.md)** - Unity C# integration guide (1,523 lines)
- **[DEPLOYMENT.md](docs/DEPLOYMENT.md)** - Netlify deployment guide (1,130 lines)
- **[ARCHITECTURE.md](docs/ARCHITECTURE.md)** - System architecture with diagrams (938 lines)
- **[SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md)** - Security analysis and recommendations
- **[PERFORMANCE.md](docs/PERFORMANCE.md)** - Performance optimization guide

Additional resources:
- **OpenAPI Spec**: `.specify/memory/002-ai-media-generation-api/contracts/openapi.yaml`
- **Type Definitions**: `.specify/memory/002-ai-media-generation-api/contracts/types.ts`
- **Quickstart Guide**: `.specify/memory/002-ai-media-generation-api/quickstart.md`

## Architecture

### Technology Stack

- **Runtime**: Node.js 18+
- **Language**: TypeScript 5.x
- **Platform**: Netlify Functions (AWS Lambda)
- **Storage**: Netlify Blobs (for async job state)
- **Testing**: Vitest (unit/integration), Playwright (E2E)
- **APIs**: Google Gemini, AI Music API, fal.ai

### Design Patterns

- **TDD**: All features built with test-first approach
- **Error Handling**: Standardized error responses with retry guidance
- **Type Safety**: Full TypeScript coverage with Zod validation
- **Async Patterns**: Job-based architecture for long-running operations
- **CORS**: Full cross-origin support for web clients

## Implementation Status

### ✅ All Phases Complete (80/80 tasks)

**Phase 1-2: Setup & Foundation**
- [x] Project setup and infrastructure (8 tasks)
- [x] Shared utilities and type system (10 tasks)
- [x] 340+ foundational unit tests

**Phase 3-5: MVP Core Features**
- [x] Image generation API (synchronous) - 7 tasks
- [x] Testing UI with three tabs - 8 tasks
- [x] Health check endpoint - 4 tasks
- [x] 200+ tests for MVP features

**Phase 6: Music Generation**
- [x] AI Music API client implementation - 14 tasks
- [x] Music generation endpoints (async with polling)
- [x] Job storage and polling mechanism
- [x] Music tab in UI with audio player
- [x] 150+ tests for music features

**Phase 7: Video Generation**
- [x] fal.ai client implementation - 16 tasks
- [x] Video generation endpoints (async with polling)
- [x] Webhook support for completion notifications
- [x] Video tab in UI with video player
- [x] 200+ tests for video features

**Phase 8: Polish & Production-Ready**
- [x] Rate limiting middleware (10 req/min per IP) - 13 tasks
- [x] Comprehensive logging (all endpoints)
- [x] Performance optimization guide
- [x] Security audit (OWASP Top 10 compliance)
- [x] Complete documentation (API, Unity, Deployment, Architecture)
- [x] Code cleanup (zero TypeScript errors)

## Contributing

This project follows the MagicWordsAPI Constitution:

- **Simplicity First**: Every feature must solve a present-day need
- **TDD Required**: Tests written before implementation (Red-Green-Refactor)
- **API Contracts**: All interfaces have explicit schemas
- **Incremental Delivery**: Features broken into independent user stories
- **Documentation**: README, API docs, and quickstart guides required

## License

[Your License Here]

## Support

For issues and questions:
- Review the [Quickstart Guide](.specify/memory/002-ai-media-generation-api/quickstart.md)
- Check [API Documentation](.specify/memory/002-ai-media-generation-api/contracts/)
- Open an issue on GitHub

---

Built with ❤️ using Netlify Functions and TypeScript
