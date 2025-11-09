# Netlify Deployment Guide - AI Media Generation API

## Overview

This guide provides comprehensive instructions for deploying the AI Media Generation API to Netlify. The application uses Netlify Functions for serverless backend API endpoints and Netlify Blobs for job persistence.

**Project Name**: magic-words-api
**Platform**: Netlify (serverless Node.js functions)
**Tech Stack**: TypeScript, Node.js 18+, Netlify Functions, Netlify Blobs

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Environment Variables](#environment-variables)
3. [Deployment Methods](#deployment-methods)
4. [Configuration Checklist](#configuration-checklist)
5. [Post-Deployment Verification](#post-deployment-verification)
6. [Rollback Procedures](#rollback-procedures)
7. [CI/CD Setup](#cicd-setup)
8. [Production Best Practices](#production-best-practices)
9. [Troubleshooting](#troubleshooting)
10. [References](#references)

---

## Prerequisites

### Required Accounts & Services

Before deploying, ensure you have:

- **Netlify Account**: Sign up at [https://app.netlify.com](https://app.netlify.com)
- **GitHub Account**: Repository code pushed to GitHub
- **Google Gemini API**:
  - Visit [https://makersuite.google.com/app/apikey](https://makersuite.google.com/app/apikey)
  - Create an API key for the Gemini API
- **AI Music API Account**:
  - Sign up at [https://www.aimusic.com](https://www.aimusic.com) or equivalent service
  - Obtain Bearer token for authentication
- **fal.ai Account**:
  - Create account at [https://fal.ai](https://fal.ai)
  - Generate API key for video generation

### Software Requirements

- **Node.js**: v18.0.0 or higher
  - Check version: `node --version`
  - Download from [https://nodejs.org](https://nodejs.org)
- **npm**: v9.0.0 or higher (comes with Node.js)
  - Check version: `npm --version`
- **Netlify CLI**: v17.0.0 or higher
  - Install: `npm install -g netlify-cli`
  - Verify: `netlify --version`
- **Git**: v2.30.0 or higher
  - Check version: `git --version`
  - Download from [https://git-scm.com](https://git-scm.com)

### Repository Setup

1. Repository must be publicly accessible on GitHub
2. Ensure `.gitignore` contains:
   ```
   node_modules/
   .env
   .env.local
   dist/
   .netlify/
   coverage/
   ```
3. All code must be committed and pushed to `main` or `develop` branch

---

## Environment Variables

### Overview

The application requires three API keys for external services. These MUST be set as environment variables in Netlify (not in version control).

### Required Environment Variables

| Variable | Description | Example | Required |
|----------|-------------|---------|----------|
| `GEMINI_API_KEY` | Google Gemini API key for image generation | `AIzaSy...` | Yes |
| `AI_MUSIC_API_KEY` | AI Music API Bearer token for music generation | `Bearer sk-...` | Yes |
| `FAL_AI_API_KEY` | fal.ai API key for video generation | `123456789abc...` | Yes |
| `NODE_ENV` | Environment name | `production` | No (auto-set by Netlify) |

### Optional Environment Variables

| Variable | Description | Default | Notes |
|----------|-------------|---------|-------|
| `LOG_LEVEL` | Logging verbosity level | `info` | Values: `debug`, `info`, `warn`, `error` |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per minute per IP | `10` | Adjust based on expected traffic |
| `FUNCTION_TIMEOUT_MS` | Function timeout in milliseconds | `30000` | Must match netlify.toml settings |

### How to Set Environment Variables

#### Method 1: Netlify Dashboard (Recommended)

1. Go to your Netlify project dashboard: [https://app.netlify.com](https://app.netlify.com)
2. Navigate to **Site Settings** → **Build & Deploy** → **Environment**
3. Click **Edit variables**
4. Add each variable:
   - Key: `GEMINI_API_KEY`
   - Value: (paste your actual API key)
   - Click **Save**
5. Repeat for `AI_MUSIC_API_KEY` and `FAL_AI_API_KEY`
6. **Important**: After adding variables, trigger a new deployment for changes to take effect
   - Go to **Deploys** → **Trigger deploy** → **Deploy site**

#### Method 2: Using `.env` File (Development Only)

Create `.env` file in project root (do NOT commit to Git):

```bash
GEMINI_API_KEY=your_actual_gemini_key_here
AI_MUSIC_API_KEY=your_actual_music_key_here
FAL_AI_API_KEY=your_actual_fal_ai_key_here
NODE_ENV=production
```

Verify it's in `.gitignore`:
```bash
echo ".env" >> .gitignore
git add .gitignore
git commit -m "Ensure .env is in .gitignore"
```

#### Method 3: Using Netlify CLI

```bash
# Login to Netlify
netlify login

# Set environment variables
netlify env:set GEMINI_API_KEY "your_key_here"
netlify env:set AI_MUSIC_API_KEY "your_key_here"
netlify env:set FAL_AI_API_KEY "your_key_here"

# Verify variables are set
netlify env:list
```

### Getting Your API Keys

#### Google Gemini API Key

1. Go to [https://makersuite.google.com/app/apikey](https://makersuite.google.com/app/apikey)
2. Create a new API key
3. Copy the key (keep it secret!)
4. Paste into Netlify environment variables

#### AI Music API Key

1. Sign in to your AI Music API account (or create one at [https://www.aimusic.com](https://www.aimusic.com))
2. Navigate to API Settings
3. Generate or copy your Bearer token
4. Format: `Bearer YOUR_TOKEN_HERE` (include "Bearer " prefix)
5. Paste into Netlify environment variables

#### fal.ai API Key

1. Go to [https://fal.ai](https://fal.ai) and sign in
2. Navigate to API Settings or Account Settings
3. Generate or copy your API key
4. Paste into Netlify environment variables

---

## Deployment Methods

### Method 1: GitHub Integration (Recommended - Automatic)

**Benefits**: Automatic deployment on every push, automatic preview deployments

#### Setup Steps

1. **Connect GitHub Repository**
   - In Netlify dashboard, click **Add new site** → **Import an existing project**
   - Choose **GitHub** as Git provider
   - Authorize Netlify to access your GitHub account
   - Select your `magic-words-api` repository
   - Click **Connect & authorize**

2. **Configure Build Settings**
   - **Base directory**: (leave empty)
   - **Build command**: `npm run build`
   - **Publish directory**: `public`
   - Click **Save & deploy**

3. **Deploy**
   - Netlify automatically triggers build and deploys to production
   - Monitor deployment progress in **Deploys** section
   - Once complete, your site is live at `https://your-site.netlify.app`

4. **Automatic Future Deployments**
   - Every push to `main` branch triggers automatic production deployment
   - Every pull request gets a preview deployment (shown in PR status checks)
   - Deploy logs are available in the Netlify dashboard

#### Monitoring Deployments

- Navigate to **Deploys** tab to view all deployments
- Click any deployment to see logs, timing, and any errors
- Failed deployments show error messages in the logs section
- Successful deployments show "Published" status

### Method 2: Netlify CLI (Manual)

**Benefits**: Deploy from local machine, good for testing before GitHub push

#### Setup Steps

1. **Install Netlify CLI**
   ```bash
   npm install -g netlify-cli
   ```

2. **Authenticate with Netlify**
   ```bash
   netlify login
   ```
   - Opens browser to authenticate
   - Grants Netlify CLI permission to access your account

3. **Link Project to Netlify**
   ```bash
   cd /path/to/magic-words-api
   netlify link
   ```
   - Select your Netlify site from the list
   - Or create a new site by selecting "Create & configure a new site"

4. **Build Locally**
   ```bash
   npm run build
   ```
   - Verifies the build process works locally
   - Creates optimized production build

5. **Deploy**
   ```bash
   netlify deploy --prod
   ```
   - Deploys to production (use `--prod` flag)
   - Without `--prod`, creates a preview deployment
   - Returns deployment URL after completion

6. **Monitor Deployment**
   ```bash
   netlify deploy:list
   ```
   - View all recent deployments

#### Useful Commands

```bash
# View build logs for most recent deployment
netlify logs --tail

# View environment variables
netlify env:list

# Check current site configuration
netlify status

# Run local dev server (tests functions locally)
netlify dev
```

### Method 3: GitHub Actions (Manual - For Advanced CI/CD)

**Benefits**: Full control over CI/CD pipeline, can run tests before deploy

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Netlify

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  build-and-test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Lint
        run: npm run lint

      - name: Type check
        run: npm run type-check

      - name: Run tests
        run: npm test

      - name: Build
        run: npm run build

      - name: Deploy to Netlify
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        uses: nwtgck/actions-netlify@v2.1
        with:
          publish-dir: './public'
          production-branch: main
          github-token: ${{ secrets.GITHUB_TOKEN }}
          deploy-message: "Deploy from GitHub Actions"
          enable-pull-request-comment: true
          enable-commit-comment: true
        env:
          NETLIFY_AUTH_TOKEN: ${{ secrets.NETLIFY_AUTH_TOKEN }}
          NETLIFY_SITE_ID: ${{ secrets.NETLIFY_SITE_ID }}
```

**Setup**:
1. Add secrets to GitHub: `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID`
2. Get values from Netlify dashboard → **Site Settings** → **API** → **Applications**
3. Push `.github/workflows/deploy.yml` to main
4. Actions automatically run and deploy on every push

---

## Configuration Checklist

### Pre-Deployment

- [ ] All code committed and pushed to GitHub
- [ ] `netlify.toml` exists in project root with correct settings:
  - [ ] Build command: `npm run build`
  - [ ] Publish directory: `public`
  - [ ] Functions directory: `netlify/functions`
  - [ ] Node bundler: `esbuild`
  - [ ] Function timeouts configured per endpoint
  - [ ] CORS headers configured for `/api/*` routes
- [ ] `.gitignore` includes:
  - [ ] `node_modules/`
  - [ ] `.env`
  - [ ] `.env.local`
  - [ ] `dist/`
  - [ ] `.netlify/`
  - [ ] `coverage/`
- [ ] `.env.example` updated with all required variables (without actual values)
- [ ] All TypeScript compiles without errors: `npm run type-check`
- [ ] All tests pass: `npm test`
- [ ] No linting errors: `npm run lint`

### Environment Setup

- [ ] Netlify account created at [https://app.netlify.com](https://app.netlify.com)
- [ ] GitHub account connected to Netlify (or using CLI)
- [ ] All three API keys obtained:
  - [ ] Google Gemini API key
  - [ ] AI Music API key
  - [ ] fal.ai API key
- [ ] Environment variables set in Netlify dashboard:
  - [ ] `GEMINI_API_KEY`
  - [ ] `AI_MUSIC_API_KEY`
  - [ ] `FAL_AI_API_KEY`

### Netlify Configuration

- [ ] Site created or repository linked in Netlify
- [ ] Build settings configured:
  - [ ] Base directory: (empty)
  - [ ] Build command: `npm run build`
  - [ ] Publish directory: `public`
- [ ] Environment variables are set (verified in Site Settings)
- [ ] Domain configured (custom domain or *.netlify.app)
- [ ] Build notifications enabled (optional but recommended)
- [ ] Deployment previews enabled (for pull requests)

### Post-Deployment

- [ ] Initial deployment completes successfully (check Deploys tab)
- [ ] All functions deployed and listed in Site Settings → Functions
- [ ] No build errors or warnings in deployment logs
- [ ] Site is accessible at the public URL

---

## Post-Deployment Verification

### Step 1: Verify Site is Live

```bash
# Check site is accessible
curl -I https://your-site.netlify.app

# Expected output:
# HTTP/2 200
```

### Step 2: Check Health Endpoint

```bash
# Test health check function
curl https://your-site.netlify.app/api/health

# Expected response:
# {
#   "status": "ok",
#   "timestamp": "2024-11-09T10:30:00Z",
#   "services": {
#     "gemini": "ok|error|unknown",
#     "aiMusic": "ok|error|unknown",
#     "falAi": "ok|error|unknown"
#   }
# }
```

### Step 3: Test Image Generation

```bash
# Test image generation endpoint
curl -X POST https://your-site.netlify.app/api/generate-image \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "A beautiful sunset over mountains",
    "style": "oil painting"
  }'

# Expected response:
# {
#   "success": true,
#   "imageData": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
#   "mimeType": "image/png",
#   "generatedAt": "2024-11-09T10:30:00Z"
# }
```

### Step 4: Verify Functions in Dashboard

1. Go to Netlify dashboard → Your Site
2. Navigate to **Site Settings** → **Functions**
3. Verify all functions are listed:
   - `generate-image`
   - `generate-music`
   - `generate-music-status`
   - `generate-video`
   - `generate-video-status`
   - `health`
4. Click each function to view logs and memory usage

### Step 5: Check Build Logs

1. Go to **Deploys** tab
2. Click the most recent deployment
3. Scroll to "Deploy log" section
4. Verify:
   - All dependencies installed successfully
   - TypeScript compilation successful
   - No warnings or errors in build output
   - Functions bundled correctly

### Step 6: Monitor Performance

1. Navigate to **Analytics** tab
2. Check:
   - Page load times
   - Function execution times
   - Error rates
   - Bandwidth usage

### Step 7: Test Each Endpoint

Create a test script `test-deployment.sh`:

```bash
#!/bin/bash

SITE_URL="https://your-site.netlify.app"

echo "Testing Health Endpoint..."
curl -s "$SITE_URL/api/health" | jq .

echo -e "\nTesting Image Generation..."
curl -s -X POST "$SITE_URL/api/generate-image" \
  -H "Content-Type: application/json" \
  -d '{"prompt": "test"}' | jq .

echo -e "\nTesting Music Generation..."
curl -s -X POST "$SITE_URL/api/generate-music" \
  -H "Content-Type: application/json" \
  -d '{"prompt": "upbeat", "style": "pop"}' | jq .

echo -e "\nTesting Video Generation..."
curl -s -X POST "$SITE_URL/api/generate-video" \
  -H "Content-Type: application/json" \
  -d '{"prompt": "test video"}' | jq .

echo -e "\nAll tests completed!"
```

Run it:
```bash
chmod +x test-deployment.sh
./test-deployment.sh
```

### Step 8: Test Static Site (UI)

1. Navigate to `https://your-site.netlify.app/` in browser
2. Verify:
   - HTML loads correctly
   - CSS styles applied
   - JavaScript console has no errors (F12 → Console tab)
   - All tabs (Image, Music, Video) visible
   - Forms are functional

---

## Rollback Procedures

### Scenario 1: Deploy Latest Version Issue

If the most recent deployment has critical issues:

#### Option A: Deploy Previous Version (Fastest)

1. Go to Netlify dashboard → **Deploys**
2. Find the last "stable" deployment (before the broken one)
3. Click the three dots (⋯) → **Publish deploy**
4. Confirm
5. Site reverts to that version immediately (usually <1 minute)

**Verification**:
```bash
curl https://your-site.netlify.app/api/health
```

#### Option B: Revert Git Commit and Push

```bash
# View recent commits
git log --oneline -n 5

# Revert to previous commit (creates a new revert commit)
git revert HEAD

# Or reset to specific commit (harder reset - use with caution)
git reset --hard <commit-hash>

# Push changes
git push origin main

# GitHub integration automatically triggers new deployment
```

Monitor in Netlify **Deploys** tab - new deployment will start automatically.

#### Option C: Use Netlify CLI

```bash
# List recent deployments
netlify deploy:list

# Promote a previous deployment to production
netlify deploy --prod --alias <deployment-id>
```

### Scenario 2: Environment Variable Issues

If functions fail due to missing or incorrect API keys:

1. **Update Variable**
   - Go to Netlify dashboard → **Site Settings** → **Build & Deploy** → **Environment**
   - Click the variable to edit
   - Update the value
   - Click **Save**

2. **Trigger New Deployment**
   - Go to **Deploys** → **Trigger deploy** → **Deploy site**
   - Wait for deployment to complete
   - Test the endpoint

3. **Verify**
   ```bash
   curl https://your-site.netlify.app/api/health
   ```

### Scenario 3: Database/Storage Issues

If Netlify Blobs has issues storing job data:

1. **Check Blob Status**
   - Go to Site Settings → Integrations → Netlify Blobs
   - Verify status is "Connected"

2. **View Logs**
   - Go to **Netlify Functions** logs
   - Filter for storage errors

3. **Contact Netlify Support**
   - If blobs are unavailable, contact Netlify support immediately
   - Provide the deployment ID and error logs

### Rollback Checklist

- [ ] Identify the broken deployment
- [ ] Confirm rollback target is stable
- [ ] Execute rollback (publish previous deploy or revert commit)
- [ ] Verify with health check
- [ ] Monitor for 5-10 minutes
- [ ] Document what went wrong
- [ ] Plan fix and redeploy

---

## CI/CD Setup

### GitHub Actions - Recommended Approach

Create `.github/workflows/deploy.yml` (see Method 3 above).

**Key Features**:
- Runs tests and linting before deployment
- Only deploys to production on push to `main`
- Creates preview deployments for pull requests
- Automated testing catches issues before production

### Netlify Build Hooks (Alternative)

Create custom deployment triggers that can be called from external services.

1. Go to Site Settings → **Build & Deploy** → **Build hooks**
2. Click **Add build hook**
3. Name: `manual-deploy`
4. Branch: `main`
5. Click **Save**
6. Copy the webhook URL

**Usage**:
```bash
# Trigger deployment from anywhere
curl -X POST https://api.netlify.com/build_hooks/your-hook-id

# From another CI/CD service
curl -X POST \
  -H "Content-Type: application/json" \
  https://api.netlify.com/build_hooks/your-hook-id
```

### Deployment Workflow Example

```
Developer Push → GitHub
       ↓
GitHub Actions → Run Tests
       ↓
       ├─ Tests Pass → Deploy to Netlify
       │        ↓
       │   Production Live
       │
       └─ Tests Fail → Block Deployment, Notify Developer
```

---

## Production Best Practices

### 1. Environment Variable Management

**Do's**:
- Store sensitive keys in Netlify environment variables (never in code)
- Use different keys for staging/production environments
- Rotate API keys every 90 days
- Use least-privilege scopes for API keys

**Don'ts**:
- Commit `.env` files to Git
- Share API keys via email or Slack
- Use the same keys across multiple environments
- Log API keys in error messages

### 2. Monitoring & Logging

**Setup Monitoring**:
1. Enable Netlify Analytics (Track page performance)
2. Monitor function execution times in dashboard
3. Set up error tracking (Sentry integration):
   ```bash
   npm install --save @sentry/node
   ```

**Add Logging**:
```typescript
// In your functions
console.log(`[${new Date().toISOString()}] Function start: ${functionName}`);
console.log(`[${new Date().toISOString()}] Duration: ${Date.now() - startTime}ms`);
```

### 3. Rate Limiting

Already implemented in the codebase - verify it's applied to all endpoints:
```typescript
// In your function handlers
import { rateLimiter } from '../shared/rate-limiter';

export const handler = async (event: HandlerEvent) => {
  const clientIp = event.headers['client-ip'] || 'unknown';

  if (!rateLimiter.allowRequest(clientIp)) {
    return {
      statusCode: 429,
      body: JSON.stringify({ error: 'Rate limit exceeded' })
    };
  }
  // ... rest of handler
};
```

### 4. CORS Policy

Current CORS allows all origins (`*`). For production:

**If serving public API** (intended use):
- Keep `Access-Control-Allow-Origin = "*"`
- It's secure because the API validates all input

**If you ever need to restrict origins**:
```toml
# In netlify.toml
[[headers]]
  for = "/api/*"
  [headers.values]
    Access-Control-Allow-Origin = "https://yourdomain.com"
```

### 5. Error Handling

**Best Practices**:
- Never expose internal error details to clients
- Log full errors server-side
- Return generic error messages to clients
- Include error ID for support reference

Example:
```typescript
export const handler = async (event: HandlerEvent) => {
  try {
    // ... endpoint logic
  } catch (error) {
    const errorId = generateJobId();
    console.error(`[${errorId}] Error in generate-image:`, error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        error: 'Internal server error',
        errorId: errorId, // For support reference
        message: 'Please contact support with error ID'
      })
    };
  }
};
```

### 6. Security Headers

Already configured in `netlify.toml`:
- `X-Content-Type-Options: nosniff` - Prevents MIME type sniffing
- `X-Frame-Options: SAMEORIGIN` - Prevents clickjacking
- `X-XSS-Protection: 1; mode=block` - XSS protection
- `Referrer-Policy: strict-origin-when-cross-origin` - Referrer control

### 7. Function Timeouts

Configured per endpoint in `netlify.toml`:
- Image generation: 30 seconds (sync operation)
- Music generation: 10 seconds (async job creation)
- Music status polling: 10 seconds
- Video generation: 10 seconds
- Video status polling: 10 seconds
- Health check: 5 seconds

**Monitoring**: Keep function execution times 20% below timeout.

### 8. Memory Allocation

Configured per endpoint in `netlify.toml`:
- Image generation: 512 MB (base64 encoding needs memory)
- Music/Video operations: 256 MB (just job management)
- Health check: 128 MB

**Monitoring**: Watch memory usage in analytics.

### 9. Caching Strategy

Static assets cached aggressively:
```toml
# Styles and scripts cached for 1 year
Cache-Control = "public, max-age=31536000, immutable"

# HTML revalidated on every request
Cache-Control = "public, max-age=0, must-revalidate"
```

### 10. Secrets Rotation

Create a schedule to rotate API keys:

**Calendar Reminder**: Every 90 days
1. Generate new API keys in each service
2. Update Netlify environment variables
3. Trigger deployment
4. Test all endpoints
5. Revoke old keys in each service

---

## Troubleshooting

### Build Failures

#### Problem: "npm ERR! code ERESOLVE"

**Cause**: Node package dependency conflict

**Solution**:
```bash
# Clear cache and reinstall
npm cache clean --force
rm -rf node_modules package-lock.json
npm install

# Force legacy dependency resolution
npm install --legacy-peer-deps
```

#### Problem: TypeScript compilation errors

**Cause**: Type errors in functions

**Solution**:
```bash
# Check types locally
npm run type-check

# Fix errors shown, then deploy
npm run build
```

#### Problem: "Cannot find module '@netlify/functions'"

**Cause**: Dependencies not installed during build

**Solution**:
1. Ensure `npm ci` runs before build (GitHub Actions)
2. Check that package.json has correct dependencies
3. Rebuild locally: `npm install && npm run build`
4. Commit package-lock.json to Git

### Runtime Failures

#### Problem: Functions return 500 error

**Steps to debug**:
1. Check function logs in Netlify dashboard → **Functions**
2. Look for error messages or stack traces
3. Verify environment variables are set:
   ```bash
   # In Netlify dashboard
   Site Settings → Build & Deploy → Environment
   ```
4. Test function locally: `netlify dev`

#### Problem: "GEMINI_API_KEY is undefined"

**Cause**: Environment variable not set or not deployed

**Solution**:
1. Go to Netlify dashboard → **Site Settings** → **Build & Deploy** → **Environment**
2. Verify `GEMINI_API_KEY` is listed
3. If missing, add it
4. Trigger new deployment: **Deploys** → **Trigger deploy**
5. Wait 5-10 minutes for deployment to complete

#### Problem: Timeout on image generation

**Cause**: API request taking too long

**Debug**:
```bash
# Test directly with API
curl -X POST https://your-site.netlify.app/api/generate-image \
  -H "Content-Type: application/json" \
  -d '{"prompt": "test"}' -w "Time: %{time_total}s\n"
```

**Solutions**:
- Check API key quota hasn't been exceeded
- Reduce image size/complexity
- Increase timeout in netlify.toml (if acceptable)
- Contact API provider if service is slow

#### Problem: 404 on API endpoints

**Cause**: Functions not deployed or routes not configured

**Debug**:
1. Check Netlify dashboard → **Site Settings** → **Functions**
2. Verify all functions are listed
3. Check netlify.toml has correct redirects
4. Verify publish directory is `public`

**Solution**:
```toml
# In netlify.toml - ensure these redirects exist:
[[redirects]]
  from = "/api/health"
  to = "/.netlify/functions/health"
  status = 200
  force = false
```

### Performance Issues

#### Problem: Slow page load

**Debug**:
1. Check **Analytics** tab in Netlify
2. Look for slow API endpoints
3. Check function memory in logs

**Solutions**:
- Enable HTTP/2 Push (automatic on Netlify)
- Compress static assets
- Use image optimization (resize images)
- Consider CDN for large files

#### Problem: High memory usage

**Debug**:
```bash
# View function memory in logs
netlify logs --tail
```

**Solutions**:
- Increase memory allocation in netlify.toml
- Optimize large base64 encoding (image generation)
- Stream responses instead of buffering

### Deployment Issues

#### Problem: Deployment stuck

**Solution**:
1. Wait 10 minutes (sometimes builds are slow)
2. If still stuck, cancel deployment:
   - Click deployment → **Cancel deploy**
3. Trigger new deployment:
   - **Deploys** → **Trigger deploy** → **Deploy site**

#### Problem: Environment variables not applied

**Cause**: Variables set but deployment happened before

**Solution**:
1. Set variable in Netlify dashboard
2. Go to **Deploys** → **Trigger deploy** → **Deploy site**
3. Wait for new deployment to complete
4. Test endpoints

#### Problem: GitHub integration not working

**Cause**: OAuth token expired or permission revoked

**Solution**:
1. Go to Site Settings → **Build & Deploy** → **Repository**
2. Click **Disconnect repository**
3. Click **Connect repository**
4. Re-authorize GitHub
5. Select repository again

### Getting Help

#### Check Resources

- **Netlify Docs**: [https://docs.netlify.com](https://docs.netlify.com)
- **Netlify Functions Docs**: [https://docs.netlify.com/functions/overview](https://docs.netlify.com/functions/overview)
- **Netlify Status**: [https://www.netlify.com/status](https://www.netlify.com/status)
- **Community Forum**: [https://community.netlify.com](https://community.netlify.com)

#### Collect Logs

Before contacting support:
1. Go to **Deploys** → Click deployment
2. Copy entire **Deploy log**
3. Go to **Functions** → Click function
4. Copy any error logs
5. Include both when reporting issues

#### Contact Netlify Support

- Netlify dashboard → **Support** → **Contact support**
- Include:
  - Site name
  - Deployment ID
  - Error logs (from above)
  - Steps to reproduce

---

## References

### Official Documentation

- [Netlify Deployment Docs](https://docs.netlify.com/site-deploys/overview/)
- [Netlify Functions Guide](https://docs.netlify.com/functions/overview/)
- [Netlify Blobs Documentation](https://docs.netlify.com/blobs/overview/)
- [Netlify Environment Variables](https://docs.netlify.com/configure-builds/environment-variables/)
- [Netlify CLI Reference](https://cli.netlify.com/)

### API Documentation

- [Google Gemini API](https://ai.google.dev/)
- [AI Music API](https://www.aimusic.com/docs)
- [fal.ai API](https://fal.ai/docs)

### Related Guides in This Project

- [API Documentation](./API.md) - API endpoints and usage
- [Security Audit](./SECURITY_AUDIT.md) - Security best practices
- [Performance Guide](./PERFORMANCE.md) - Optimization techniques
- [Unity Integration](./UNITY_INTEGRATION.md) - Client integration examples

### Useful Tools

- **Postman**: [https://www.postman.com](https://www.postman.com) - API testing
- **curl**: Command-line HTTP client (included on most systems)
- **jq**: JSON processor for CLI parsing
- **Netlify CLI**: `npm install -g netlify-cli`

---

## Deployment Checklist Summary

### Before First Deployment

- [ ] Node.js v18+ installed
- [ ] All code committed to GitHub
- [ ] API keys obtained from all three services
- [ ] `.env.example` updated (without actual values)
- [ ] `.gitignore` includes `.env`
- [ ] Tests pass: `npm test`
- [ ] Build succeeds: `npm run build`
- [ ] No linting errors: `npm run lint`

### Netlify Setup

- [ ] Netlify account created
- [ ] GitHub repository linked to Netlify
- [ ] Build command set to `npm run build`
- [ ] Publish directory set to `public`
- [ ] All three API keys added to environment variables
- [ ] Build settings saved

### After Deployment

- [ ] Health endpoint returns 200
- [ ] Image generation works: `curl /api/generate-image`
- [ ] Static UI loads in browser
- [ ] No errors in function logs
- [ ] Performance acceptable (check analytics)

### Regular Maintenance

- [ ] Monitor deployment logs weekly
- [ ] Check analytics for errors
- [ ] Rotate API keys every 90 days
- [ ] Update dependencies monthly
- [ ] Review security headers quarterly

---

## Quick Start Command Reference

```bash
# Local Development
npm install                    # Install dependencies
npm run dev                    # Start local dev server with functions
npm test                       # Run all tests
npm run lint                   # Check for linting errors

# Build & Deploy
npm run build                  # Build for production
npm run type-check            # Check TypeScript types
netlify login                 # Authenticate with Netlify
netlify link                  # Link current project to Netlify site
netlify deploy --prod         # Deploy to production (CLI)
netlify deploy --alias preview # Deploy preview version

# Debugging
netlify logs --tail           # View live function logs
netlify functions:list        # List all deployed functions
netlify env:list              # View all environment variables
curl https://your-site.netlify.app/api/health  # Test health endpoint

# Troubleshooting
npm cache clean --force       # Clear npm cache
rm -rf node_modules           # Clear node_modules
npm install                   # Reinstall everything
```

---

**Last Updated**: November 2024
**API Version**: 1.0.0
**Node Version**: 18.0.0+
**Netlify Build**: Automated via GitHub or CLI

For questions or issues, refer to the troubleshooting section or contact Netlify support.
