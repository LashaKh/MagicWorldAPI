/**
 * E2E Tests for Video Generation Tab in Testing UI
 *
 * Tests the complete user flow for video generation through the web UI:
 * - Form interaction and validation
 * - Loading states with progress indicators
 * - Job creation and polling
 * - Successful video generation
 * - Error handling
 * - Video player display and download
 * - Progress bar updates during polling
 * - Optional webhook URL support
 *
 * @see public/index.html
 * @see public/app.js
 * @see netlify/functions/generate-video.ts
 * @see netlify/functions/generate-video-status.ts
 */

import { test, expect, type Page } from '@playwright/test';

// ============================================================================
// Constants
// ============================================================================

const VIDEO_GENERATION_TIMEOUT = 180000; // 3 minutes for video generation
const SHORT_TIMEOUT = 5000; // 5 seconds for UI interactions
const POLL_INTERVAL = 10000; // 10 seconds polling interval

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Navigate to the UI and switch to the video tab
 */
async function navigateToVideoTab(page: Page) {
  await page.goto('/');
  await expect(page).toHaveTitle(/AI Media Generation/);

  // Click on video tab
  const videoTab = page.locator('#tab-video');
  await videoTab.click();
  await expect(videoTab).toHaveClass(/active/);
}

/**
 * Fill the video generation form with provided parameters
 */
async function fillVideoForm(page: Page, params: {
  prompt?: string;
  duration?: number;
  webhookUrl?: string;
}) {
  if (params.prompt !== undefined) {
    const promptTextarea = page.locator('#video-prompt');
    await promptTextarea.fill(params.prompt);
  }

  if (params.duration !== undefined) {
    const durationInput = page.locator('#video-duration');
    await durationInput.fill(params.duration.toString());
  }

  if (params.webhookUrl !== undefined) {
    const webhookInput = page.locator('#video-webhook');
    await webhookInput.fill(params.webhookUrl);
  }
}

/**
 * Submit the video generation form
 */
async function submitVideoForm(page: Page) {
  const submitButton = page.locator('#form-video button[type="submit"]');
  await submitButton.click();
}

/**
 * Wait for video generation to complete
 */
async function waitForVideoGeneration(page: Page) {
  // Wait for loading state to appear
  const loadingContainer = page.locator('#video-loading');
  await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

  // Wait for result area to appear (loading should hide)
  const resultArea = page.locator('#video-result');
  await expect(resultArea).toBeVisible({ timeout: VIDEO_GENERATION_TIMEOUT });

  // Ensure loading is hidden
  await expect(loadingContainer).toBeHidden();
}

/**
 * Mock the API response for successful job creation
 */
async function mockSuccessfulJobCreation(page: Page, jobId: string = 'test-video-job-123') {
  await page.route('**/api/generate-video', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          jobId: jobId,
          status: 'processing',
          message: 'Video generation job created successfully',
        },
      }),
    });
  });
}

/**
 * Mock the API response for job status polling (completed)
 */
async function mockCompletedJobStatus(page: Page, jobId: string = 'test-video-job-123') {
  await page.route(`**/api/generate-video/status/${jobId}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          jobId: jobId,
          status: 'completed',
          result: {
            videoUrl: 'https://example.com/video.mp4',
            duration: 5,
          },
          completedAt: new Date().toISOString(),
        },
      }),
    });
  });
}

/**
 * Mock the API response for job status polling (processing with progress)
 */
async function mockProcessingJobStatus(page: Page, jobId: string = 'test-video-job-123') {
  let pollCount = 0;
  await page.route(`**/api/generate-video/status/${jobId}`, async (route) => {
    pollCount++;

    // After 2 polls, return completed status
    if (pollCount >= 2) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            jobId: jobId,
            status: 'completed',
            result: {
              videoUrl: 'https://example.com/video.mp4',
              duration: 5,
            },
            completedAt: new Date().toISOString(),
          },
        }),
      });
    } else {
      // Still processing
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            jobId: jobId,
            status: 'processing',
            message: 'Video generation in progress',
          },
        }),
      });
    }
  });
}

/**
 * Mock the API response for error scenarios
 */
async function mockErrorResponse(page: Page, errorCode: string, message: string, statusCode: number = 400) {
  await page.route('**/api/generate-video', async (route) => {
    await route.fulfill({
      status: statusCode,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        error: {
          code: errorCode,
          message: message,
          timestamp: new Date().toISOString(),
          retryable: false,
        },
      }),
    });
  });
}

/**
 * Mock the API response for job status error
 */
async function mockJobStatusError(page: Page, jobId: string, errorMessage: string) {
  await page.route(`**/api/generate-video/status/${jobId}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          jobId: jobId,
          status: 'failed',
          error: errorMessage,
          failedAt: new Date().toISOString(),
        },
      }),
    });
  });
}

// ============================================================================
// Test Suite: UI Loading and Navigation
// ============================================================================

test.describe('Video Generation UI - Page Load', () => {
  test('should display the video tab', async ({ page }) => {
    await page.goto('/');

    // Verify video tab exists
    const videoTab = page.locator('#tab-video');
    await expect(videoTab).toBeVisible();
    await expect(videoTab).toContainText('Video Generation');
  });

  test('should switch to video tab when clicked', async ({ page }) => {
    await navigateToVideoTab(page);

    // Verify video tab is active
    const videoTab = page.locator('#tab-video');
    await expect(videoTab).toHaveClass(/active/);
    await expect(videoTab).toHaveAttribute('aria-selected', 'true');

    // Verify video panel is visible
    const videoPanel = page.locator('#panel-video');
    await expect(videoPanel).toBeVisible();
  });

  test('should display the video generation form', async ({ page }) => {
    await navigateToVideoTab(page);

    // Check form elements
    const form = page.locator('#form-video');
    await expect(form).toBeVisible();

    // Check all form fields
    await expect(page.locator('#video-prompt')).toBeVisible();
    await expect(page.locator('#video-duration')).toBeVisible();
    await expect(page.locator('#video-webhook')).toBeVisible();

    const submitButton = form.locator('button[type="submit"]');
    await expect(submitButton).toBeVisible();
    await expect(submitButton).toContainText('Generate Video');
  });

  test('should not show loading or result areas initially', async ({ page }) => {
    await navigateToVideoTab(page);

    const loadingContainer = page.locator('#video-loading');
    const resultArea = page.locator('#video-result');
    const errorArea = page.locator('#video-error');

    await expect(loadingContainer).toBeHidden();
    await expect(resultArea).toBeHidden();
    await expect(errorArea).toBeHidden();
  });
});

// ============================================================================
// Test Suite: Form Interaction
// ============================================================================

test.describe('Video Generation UI - Form Interaction', () => {
  test('should allow typing in the prompt textarea', async ({ page }) => {
    await navigateToVideoTab(page);

    const promptTextarea = page.locator('#video-prompt');
    const testPrompt = 'A serene ocean sunset with waves';

    await promptTextarea.fill(testPrompt);
    await expect(promptTextarea).toHaveValue(testPrompt);
  });

  test('should show placeholder text in empty prompt field', async ({ page }) => {
    await navigateToVideoTab(page);

    const promptTextarea = page.locator('#video-prompt');
    await expect(promptTextarea).toHaveAttribute('placeholder', /Describe the video/);
  });

  test('should prevent form submission with empty prompt', async ({ page }) => {
    await navigateToVideoTab(page);

    const form = page.locator('#form-video');
    const promptTextarea = page.locator('#video-prompt');

    // Clear the textarea
    await promptTextarea.clear();

    // Try to submit - browser validation should prevent it
    const submitButton = form.locator('button[type="submit"]');
    await submitButton.click();

    // Form should show validation message (browser native)
    const validationMessage = await promptTextarea.evaluate((el: HTMLTextAreaElement) => el.validationMessage);
    expect(validationMessage).toBeTruthy();
  });

  test('should allow setting duration', async ({ page }) => {
    await navigateToVideoTab(page);

    const durationInput = page.locator('#video-duration');
    await durationInput.fill('8');
    await expect(durationInput).toHaveValue('8');
  });

  test('should have default duration value', async ({ page }) => {
    await navigateToVideoTab(page);

    const durationInput = page.locator('#video-duration');
    await expect(durationInput).toHaveValue('5');
  });

  test('should allow entering webhook URL', async ({ page }) => {
    await navigateToVideoTab(page);

    const webhookInput = page.locator('#video-webhook');
    const webhookUrl = 'https://example.com/webhook';
    await webhookInput.fill(webhookUrl);
    await expect(webhookInput).toHaveValue(webhookUrl);
  });

  test('should allow filling complete form', async ({ page }) => {
    await navigateToVideoTab(page);

    await fillVideoForm(page, {
      prompt: 'A flying drone over mountains',
      duration: 7,
      webhookUrl: 'https://example.com/callback',
    });

    await expect(page.locator('#video-prompt')).toHaveValue('A flying drone over mountains');
    await expect(page.locator('#video-duration')).toHaveValue('7');
    await expect(page.locator('#video-webhook')).toHaveValue('https://example.com/callback');
  });

  test('should allow omitting optional webhook URL', async ({ page }) => {
    await navigateToVideoTab(page);

    await fillVideoForm(page, {
      prompt: 'A beautiful forest scene',
      duration: 5,
    });

    const webhookInput = page.locator('#video-webhook');
    await expect(webhookInput).toHaveValue('');
  });
});

// ============================================================================
// Test Suite: Successful Video Generation Flow
// ============================================================================

test.describe('Video Generation UI - Success Flow', () => {
  test('should show loading spinner when form is submitted', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'A peaceful meadow',
      duration: 5,
    });
    await submitVideoForm(page);

    const loadingContainer = page.locator('#video-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    const loadingText = page.locator('#video-loading .loading-text');
    await expect(loadingText).toContainText(/Generating/i);

    const spinner = page.locator('#video-loading .loading-spinner');
    await expect(spinner).toBeVisible();
  });

  test('should show progress bar during generation', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'A bustling city street',
      duration: 5,
    });
    await submitVideoForm(page);

    const loadingContainer = page.locator('#video-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    const progressBar = page.locator('.progress-bar');
    await expect(progressBar).toBeVisible();

    const progressFill = page.locator('#video-progress');
    await expect(progressFill).toBeVisible();
  });

  test('should successfully create job and complete video generation', async ({ page }) => {
    await navigateToVideoTab(page);
    const jobId = 'test-video-456';
    await mockSuccessfulJobCreation(page, jobId);
    await mockCompletedJobStatus(page, jobId);

    await fillVideoForm(page, {
      prompt: 'A magical forest with glowing trees',
      duration: 5,
    });
    await submitVideoForm(page);

    // Wait for video generation to complete
    await waitForVideoGeneration(page);

    // Verify result area is visible
    const resultArea = page.locator('#video-result');
    await expect(resultArea).toBeVisible();

    // Verify video player is displayed
    const videoPlayer = page.locator('#video-player');
    await expect(videoPlayer).toBeVisible();

    // Verify job ID is displayed
    const jobIdDisplay = page.locator('#video-job-id');
    await expect(jobIdDisplay).toContainText(jobId);
  });

  test('should poll job status and update progress', async ({ page }) => {
    await navigateToVideoTab(page);
    const jobId = 'test-video-789';
    await mockSuccessfulJobCreation(page, jobId);
    await mockProcessingJobStatus(page, jobId);

    await fillVideoForm(page, {
      prompt: 'A dancing robot',
      duration: 5,
    });
    await submitVideoForm(page);

    // Wait for loading to appear
    const loadingContainer = page.locator('#video-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    // Progress bar should be updating
    const progressFill = page.locator('#video-progress');
    await expect(progressFill).toBeVisible();

    // Wait for completion
    await waitForVideoGeneration(page);

    // Verify completed
    const resultArea = page.locator('#video-result');
    await expect(resultArea).toBeVisible();
  });

  test('should display download button after successful generation', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'A sunset over the ocean',
      duration: 5,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const downloadButton = page.locator('#video-download');
    await expect(downloadButton).toBeVisible();
    await expect(downloadButton).toContainText(/Download/i);
  });

  test('should hide loading state when video is ready', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'A flowing river',
      duration: 5,
    });
    await submitVideoForm(page);

    await waitForVideoGeneration(page);

    const loadingContainer = page.locator('#video-loading');
    await expect(loadingContainer).toBeHidden();
  });

  test('should display video player with correct source', async ({ page }) => {
    await navigateToVideoTab(page);
    const jobId = 'test-video-source';
    await mockSuccessfulJobCreation(page, jobId);
    await mockCompletedJobStatus(page, jobId);

    await fillVideoForm(page, {
      prompt: 'A mountain landscape',
      duration: 5,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const videoPlayer = page.locator('#video-player');
    const videoSource = page.locator('#video-source');

    await expect(videoPlayer).toBeVisible();
    await expect(videoSource).toHaveAttribute('src', 'https://example.com/video.mp4');
  });

  test('should generate video with different prompts consecutively', async ({ page }) => {
    await navigateToVideoTab(page);

    // First generation
    const jobId1 = 'video-job-1';
    await mockSuccessfulJobCreation(page, jobId1);
    await mockCompletedJobStatus(page, jobId1);

    await fillVideoForm(page, {
      prompt: 'A red car driving',
      duration: 5,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const jobIdDisplay = page.locator('#video-job-id');
    await expect(jobIdDisplay).toContainText(jobId1);

    // Second generation
    const jobId2 = 'video-job-2';
    await mockSuccessfulJobCreation(page, jobId2);
    await mockCompletedJobStatus(page, jobId2);

    const promptTextarea = page.locator('#video-prompt');
    await promptTextarea.clear();
    await fillVideoForm(page, {
      prompt: 'A blue airplane flying',
      duration: 7,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    await expect(jobIdDisplay).toContainText(jobId2);
  });

  test('should handle webhook URL in request', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'A running cheetah',
      duration: 5,
      webhookUrl: 'https://example.com/webhook',
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const resultArea = page.locator('#video-result');
    await expect(resultArea).toBeVisible();
  });
});

// ============================================================================
// Test Suite: Error Handling
// ============================================================================

test.describe('Video Generation UI - Error Handling', () => {
  test('should display error message when API returns error', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockErrorResponse(page, 'INVALID_PARAMS', 'Invalid video parameters', 400);

    await fillVideoForm(page, {
      prompt: 'Test video',
      duration: 5,
    });
    await submitVideoForm(page);

    const loadingContainer = page.locator('#video-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    const errorArea = page.locator('#video-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/invalid/i);

    await expect(loadingContainer).toBeHidden();

    const resultArea = page.locator('#video-result');
    await expect(resultArea).toBeHidden();
  });

  test('should handle job failure during polling', async ({ page }) => {
    await navigateToVideoTab(page);
    const jobId = 'failed-video-job';
    await mockSuccessfulJobCreation(page, jobId);
    await mockJobStatusError(page, jobId, 'Video generation failed due to invalid parameters');

    await fillVideoForm(page, {
      prompt: 'Test video',
      duration: 5,
    });
    await submitVideoForm(page);

    const errorArea = page.locator('#video-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/failed/i);

    const loadingContainer = page.locator('#video-loading');
    await expect(loadingContainer).toBeHidden();
  });

  test('should handle rate limit error', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockErrorResponse(
      page,
      'RATE_LIMIT_EXCEEDED',
      'Too many requests. Please try again later.',
      429
    );

    await fillVideoForm(page, {
      prompt: 'A beautiful landscape',
      duration: 5,
    });
    await submitVideoForm(page);

    const errorArea = page.locator('#video-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/rate limit|too many/i);
  });

  test('should handle service unavailable error', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockErrorResponse(
      page,
      'SERVICE_UNAVAILABLE',
      'The video generation service is temporarily unavailable',
      503
    );

    await fillVideoForm(page, {
      prompt: 'A mountain vista',
      duration: 5,
    });
    await submitVideoForm(page);

    const errorArea = page.locator('#video-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/unavailable/i);
  });

  test('should handle network error gracefully', async ({ page }) => {
    await navigateToVideoTab(page);
    await page.route('**/api/generate-video', (route) => route.abort('failed'));

    await fillVideoForm(page, {
      prompt: 'Test video',
      duration: 5,
    });
    await submitVideoForm(page);

    const errorArea = page.locator('#video-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
  });

  test('should clear previous error when submitting new request', async ({ page }) => {
    await navigateToVideoTab(page);

    // First request with error
    await mockErrorResponse(page, 'INVALID_PARAMS', 'Invalid parameters', 400);
    await fillVideoForm(page, {
      prompt: 'Test video',
      duration: 5,
    });
    await submitVideoForm(page);

    const errorArea = page.locator('#video-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });

    // Second request with success
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    const promptTextarea = page.locator('#video-prompt');
    await promptTextarea.clear();
    await fillVideoForm(page, {
      prompt: 'Valid video prompt',
      duration: 5,
    });
    await submitVideoForm(page);

    // Error should be hidden
    await expect(errorArea).toBeHidden();
  });

  test('should handle timeout error', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockErrorResponse(
      page,
      'TIMEOUT',
      'Request timed out. Please try again.',
      408
    );

    await fillVideoForm(page, {
      prompt: 'A complex video scene',
      duration: 5,
    });
    await submitVideoForm(page);

    const errorArea = page.locator('#video-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/timeout/i);
  });

  test('should handle invalid webhook URL error', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockErrorResponse(
      page,
      'INVALID_WEBHOOK_URL',
      'The provided webhook URL is invalid',
      400
    );

    await fillVideoForm(page, {
      prompt: 'A video scene',
      duration: 5,
      webhookUrl: 'not-a-valid-url',
    });
    await submitVideoForm(page);

    const errorArea = page.locator('#video-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/invalid/i);
  });
});

// ============================================================================
// Test Suite: Progress Bar Updates
// ============================================================================

test.describe('Video Generation UI - Progress Bar', () => {
  test('should show progress bar during job processing', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockProcessingJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'A peaceful garden',
      duration: 5,
    });
    await submitVideoForm(page);

    const loadingContainer = page.locator('#video-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    const progressBar = page.locator('.progress-bar');
    await expect(progressBar).toBeVisible();
  });

  test('should update progress bar during polling', async ({ page }) => {
    await navigateToVideoTab(page);
    const jobId = 'progress-video-job';
    await mockSuccessfulJobCreation(page, jobId);
    await mockProcessingJobStatus(page, jobId);

    await fillVideoForm(page, {
      prompt: 'A waterfall scene',
      duration: 5,
    });
    await submitVideoForm(page);

    const progressFill = page.locator('#video-progress');
    await expect(progressFill).toBeVisible();

    // Wait for some polling to occur
    await page.waitForTimeout(POLL_INTERVAL + 1000);

    // Progress should still be visible while processing
    await expect(progressFill).toBeVisible();
  });

  test('should reach 100% progress on completion', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'A starry night sky',
      duration: 5,
    });
    await submitVideoForm(page);

    await waitForVideoGeneration(page);

    // Progress should be at 100% (width: 100%)
    const progressFill = page.locator('#video-progress');
    const width = await progressFill.evaluate((el) => {
      return window.getComputedStyle(el).width;
    });

    // The parent progress bar's width
    const progressBar = page.locator('.progress-bar');
    const parentWidth = await progressBar.evaluate((el) => {
      return window.getComputedStyle(el).width;
    });

    // Progress fill should be close to parent width (100%)
    expect(width).toBe(parentWidth);
  });
});

// ============================================================================
// Test Suite: Edge Cases
// ============================================================================

test.describe('Video Generation UI - Edge Cases', () => {
  test('should handle minimum duration value', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'A quick scene',
      duration: 3,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const resultArea = page.locator('#video-result');
    await expect(resultArea).toBeVisible();
  });

  test('should handle maximum duration value', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'A long scene',
      duration: 10,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const resultArea = page.locator('#video-result');
    await expect(resultArea).toBeVisible();
  });

  test('should handle special characters in prompt', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    const specialPrompt = 'A video with "quotes", symbols: @#$%^&*(), and emoji 🎬';
    await fillVideoForm(page, {
      prompt: specialPrompt,
      duration: 5,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const resultArea = page.locator('#video-result');
    await expect(resultArea).toBeVisible();
  });

  test('should handle unicode characters in prompt', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    const unicodePrompt = '日本語のプロンプト - A beautiful sakura scene';
    await fillVideoForm(page, {
      prompt: unicodePrompt,
      duration: 5,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const resultArea = page.locator('#video-result');
    await expect(resultArea).toBeVisible();
  });

  test('should handle very long prompts', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    const longPrompt = 'A'.repeat(1000);
    await fillVideoForm(page, {
      prompt: longPrompt,
      duration: 5,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const resultArea = page.locator('#video-result');
    await expect(resultArea).toBeVisible();
  });

  test('should disable submit button while generating', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);

    // Mock a slow status response
    await page.route('**/api/generate-video/status/**', async (route) => {
      await page.waitForTimeout(2000);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            jobId: 'test-video-job',
            status: 'completed',
            result: {
              videoUrl: 'https://example.com/video.mp4',
              duration: 5,
            },
          },
        }),
      });
    });

    await fillVideoForm(page, {
      prompt: 'Test video',
      duration: 5,
    });
    await submitVideoForm(page);

    const submitButton = page.locator('#form-video button[type="submit"]');
    await expect(submitButton).toBeDisabled();
  });
});

// ============================================================================
// Test Suite: Accessibility
// ============================================================================

test.describe('Video Generation UI - Accessibility', () => {
  test('should have proper ARIA labels', async ({ page }) => {
    await navigateToVideoTab(page);

    const promptTextarea = page.locator('#video-prompt');
    await expect(promptTextarea).toHaveAttribute('aria-required', 'true');

    const errorArea = page.locator('#video-error');
    await expect(errorArea).toHaveAttribute('role', 'alert');

    const durationInput = page.locator('#video-duration');
    await expect(durationInput).toHaveAttribute('aria-describedby', 'video-duration-hint');

    const webhookInput = page.locator('#video-webhook');
    await expect(webhookInput).toHaveAttribute('aria-describedby', 'video-webhook-hint');
  });

  test('should be keyboard navigable', async ({ page }) => {
    await navigateToVideoTab(page);

    // Tab through form fields
    await page.keyboard.press('Tab');
    const promptTextarea = page.locator('#video-prompt');
    await expect(promptTextarea).toBeFocused();

    await page.keyboard.type('A beautiful landscape');
    await expect(promptTextarea).toHaveValue('A beautiful landscape');
  });

  test('should have descriptive hints for form fields', async ({ page }) => {
    await navigateToVideoTab(page);

    const durationHint = page.locator('#video-duration-hint');
    await expect(durationHint).toBeVisible();
    await expect(durationHint).toContainText(/Video length|duration/i);

    const webhookHint = page.locator('#video-webhook-hint');
    await expect(webhookHint).toBeVisible();
    await expect(webhookHint).toContainText(/webhook|notification/i);
  });

  test('should have descriptive label for video player', async ({ page }) => {
    await navigateToVideoTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillVideoForm(page, {
      prompt: 'Test video',
      duration: 5,
    });
    await submitVideoForm(page);
    await waitForVideoGeneration(page);

    const videoPlayer = page.locator('#video-player');
    await expect(videoPlayer).toBeVisible();

    // Video should have controls for accessibility
    await expect(videoPlayer).toHaveAttribute('controls');
  });
});
