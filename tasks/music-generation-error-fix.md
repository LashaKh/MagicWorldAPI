# Music Generation Error Fix - Plan

## Problem
Getting 500/503 errors when trying to generate music:
- `POST http://localhost:8888/api/generate-music 500 (Internal Server Error)`
- `POST http://localhost:8888/api/generate-music 503 (Service Unavailable)`

## Root Cause Analysis
The AI Music API client is using a **placeholder base URL** instead of the actual API endpoint.

**Location**: `netlify/functions/shared/clients/ai-music.ts:78`
- **Current**: `https://api.aimusic.example.com/v1` (placeholder)
- **Should be**: `https://api.aimusic.so` (actual API)

This causes the client to make requests to a non-existent domain, resulting in connection errors that manifest as 500/503 responses.

## Implementation Plan

### Task 1: Fix AI Music Client Base URL
- [x] Identify the issue (placeholder URL in ai-music.ts)
- [x] Update the base URL from placeholder to actual endpoint
- [x] Add support for `AI_MUSIC_API_BASE_URL` environment variable for flexibility
- [x] Updated to use `https://api.aimusic.so` (no version path needed)

### Task 2: Test the Fix
- [x] Stop old netlify dev server
- [ ] Start netlify dev server (run `npm run dev`)
- [ ] Test music generation request
- [ ] Verify successful API calls

## Changes Required

**File**: `netlify/functions/shared/clients/ai-music.ts`
- Line 78: Change `baseUrl: 'https://api.aimusic.example.com/v1'`
- To: Use environment variable with fallback to `'https://api.aimusic.so'`

## Notes
- The API key is already configured correctly in .env: `AI_MUSIC_API_KEY=sk_e5f50896f3ec45bf952c1354a04d4820`
- The .env.example shows support for custom base URLs: `AI_MUSIC_API_BASE_URL=https://api.aimusic.so`
- Need to verify if the API uses `/v1` path or not

## Review

### Final Solution

After troubleshooting, we discovered multiple issues:

1. **Wrong API Service Initially**: Started with placeholder URL `https://api.aimusic.example.com/v1`
2. **Wrong Base URL**: Documentation showed `/v1/suno/create` but actual endpoint is `/api/v1/suno/create`
3. **Invalid API Key**: First key didn't work, replaced with working key
4. **Parameter Mapping**: Successfully mapped parameters to API format

### Final Configuration

**Base URL**: `https://api.aimusicapi.ai/api/v1`
**Endpoint**: `/suno/create`
**Full URL**: `https://api.aimusicapi.ai/api/v1/suno/create`
**API Key**: `sk_c343b30956dd488c89025f198c7d50cc`

**Parameter Mapping**:
- `mood` + `style` → `gpt_description_prompt`
- `instrumental` → `make_instrumental`
- `lyrics` → `prompt` (when custom_mode=true)
- `model` → `mv` (chirp-v4/v3-5/v3-0)

### Files Modified

1. `/netlify/functions/shared/clients/ai-music.ts` - Fixed base URL and parameter mapping
2. `/.env` - Updated AI_MUSIC_API_KEY

**Status**: ✓ Fixed and ready for testing
