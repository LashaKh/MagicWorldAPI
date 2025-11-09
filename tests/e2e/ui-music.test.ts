/**
 * E2E Tests for Music Generation Tab in Testing UI
 *
 * Tests the complete user flow for music generation through the web UI:
 * - Form interaction and validation
 * - Loading states with progress indicators
 * - Job creation and polling
 * - Successful music generation
 * - Error handling
 * - Music player display and download
 * - Progress bar updates during polling
 *
 * @see public/index.html
 * @see public/app.js
 * @see netlify/functions/generate-music.ts
 * @see netlify/functions/generate-music-status.ts
 */

import { test, expect, type Page } from '@playwright/test';

// ============================================================================
// Constants
// ============================================================================

const MUSIC_GENERATION_TIMEOUT = 120000; // 2 minutes for music generation
const SHORT_TIMEOUT = 5000; // 5 seconds for UI interactions
const POLL_INTERVAL = 5000; // 5 seconds polling interval

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Navigate to the UI and switch to the music tab
 */
async function navigateToMusicTab(page: Page) {
  await page.goto('/');
  await expect(page).toHaveTitle(/AI Media Generation/);

  // Click on music tab
  const musicTab = page.locator('#tab-music');
  await musicTab.click();
  await expect(musicTab).toHaveClass(/active/);
}

/**
 * Fill the music generation form with provided parameters
 */
async function fillMusicForm(page: Page, params: {
  mood?: string;
  style?: string;
  duration?: number;
  model?: string;
  lyrics?: string;
  instrumental?: boolean;
}) {
  if (params.mood !== undefined) {
    const moodInput = page.locator('#music-mood');
    await moodInput.fill(params.mood);
  }

  if (params.style !== undefined) {
    const styleInput = page.locator('#music-style');
    await styleInput.fill(params.style);
  }

  if (params.duration !== undefined) {
    const durationInput = page.locator('#music-duration');
    await durationInput.fill(params.duration.toString());
  }

  if (params.model !== undefined) {
    const modelSelect = page.locator('#music-model');
    await modelSelect.selectOption(params.model);
  }

  if (params.lyrics !== undefined) {
    const lyricsTextarea = page.locator('#music-lyrics');
    await lyricsTextarea.fill(params.lyrics);
  }

  if (params.instrumental !== undefined) {
    const instrumentalCheckbox = page.locator('#music-instrumental');
    if (params.instrumental) {
      await instrumentalCheckbox.check();
    } else {
      await instrumentalCheckbox.uncheck();
    }
  }
}

/**
 * Submit the music generation form
 */
async function submitMusicForm(page: Page) {
  const submitButton = page.locator('#form-music button[type="submit"]');
  await submitButton.click();
}

/**
 * Wait for music generation to complete
 */
async function waitForMusicGeneration(page: Page) {
  // Wait for loading state to appear
  const loadingContainer = page.locator('#music-loading');
  await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

  // Wait for result area to appear (loading should hide)
  const resultArea = page.locator('#music-result');
  await expect(resultArea).toBeVisible({ timeout: MUSIC_GENERATION_TIMEOUT });

  // Ensure loading is hidden
  await expect(loadingContainer).toBeHidden();
}

/**
 * Mock the API response for successful job creation
 */
async function mockSuccessfulJobCreation(page: Page, jobId: string = 'test-job-123') {
  await page.route('**/api/generate-music', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          jobId: jobId,
          status: 'processing',
          message: 'Music generation job created successfully',
        },
      }),
    });
  });
}

/**
 * Mock the API response for job status polling (completed)
 */
async function mockCompletedJobStatus(page: Page, jobId: string = 'test-job-123') {
  await page.route(`**/api/generate-music/status/${jobId}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          jobId: jobId,
          status: 'completed',
          result: {
            audioUrl: 'https://example.com/music.mp3',
            duration: 30,
            model: 'suno',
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
async function mockProcessingJobStatus(page: Page, jobId: string = 'test-job-123') {
  let pollCount = 0;
  await page.route(`**/api/generate-music/status/${jobId}`, async (route) => {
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
              audioUrl: 'https://example.com/music.mp3',
              duration: 30,
              model: 'suno',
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
            message: 'Music generation in progress',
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
  await page.route('**/api/generate-music', async (route) => {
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
  await page.route(`**/api/generate-music/status/${jobId}`, async (route) => {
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

test.describe('Music Generation UI - Page Load', () => {
  test('should display the music tab', async ({ page }) => {
    await page.goto('/');

    // Verify music tab exists
    const musicTab = page.locator('#tab-music');
    await expect(musicTab).toBeVisible();
    await expect(musicTab).toContainText('Music Generation');
  });

  test('should switch to music tab when clicked', async ({ page }) => {
    await navigateToMusicTab(page);

    // Verify music tab is active
    const musicTab = page.locator('#tab-music');
    await expect(musicTab).toHaveClass(/active/);
    await expect(musicTab).toHaveAttribute('aria-selected', 'true');

    // Verify music panel is visible
    const musicPanel = page.locator('#panel-music');
    await expect(musicPanel).toBeVisible();
  });

  test('should display the music generation form', async ({ page }) => {
    await navigateToMusicTab(page);

    // Check form elements
    const form = page.locator('#form-music');
    await expect(form).toBeVisible();

    // Check all form fields
    await expect(page.locator('#music-mood')).toBeVisible();
    await expect(page.locator('#music-style')).toBeVisible();
    await expect(page.locator('#music-duration')).toBeVisible();
    await expect(page.locator('#music-model')).toBeVisible();
    await expect(page.locator('#music-lyrics')).toBeVisible();
    await expect(page.locator('#music-instrumental')).toBeVisible();

    const submitButton = form.locator('button[type="submit"]');
    await expect(submitButton).toBeVisible();
    await expect(submitButton).toContainText('Generate Music');
  });

  test('should not show loading or result areas initially', async ({ page }) => {
    await navigateToMusicTab(page);

    const loadingContainer = page.locator('#music-loading');
    const resultArea = page.locator('#music-result');
    const errorArea = page.locator('#music-error');

    await expect(loadingContainer).toBeHidden();
    await expect(resultArea).toBeHidden();
    await expect(errorArea).toBeHidden();
  });
});

// ============================================================================
// Test Suite: Form Interaction
// ============================================================================

test.describe('Music Generation UI - Form Interaction', () => {
  test('should allow filling in mood field', async ({ page }) => {
    await navigateToMusicTab(page);

    const moodInput = page.locator('#music-mood');
    await moodInput.fill('happy and energetic');
    await expect(moodInput).toHaveValue('happy and energetic');
  });

  test('should allow filling in style field', async ({ page }) => {
    await navigateToMusicTab(page);

    const styleInput = page.locator('#music-style');
    await styleInput.fill('electronic jazz');
    await expect(styleInput).toHaveValue('electronic jazz');
  });

  test('should allow setting duration', async ({ page }) => {
    await navigateToMusicTab(page);

    const durationInput = page.locator('#music-duration');
    await durationInput.fill('60');
    await expect(durationInput).toHaveValue('60');
  });

  test('should have default duration value', async ({ page }) => {
    await navigateToMusicTab(page);

    const durationInput = page.locator('#music-duration');
    await expect(durationInput).toHaveValue('30');
  });

  test('should allow selecting model', async ({ page }) => {
    await navigateToMusicTab(page);

    const modelSelect = page.locator('#music-model');
    await modelSelect.selectOption('producer');
    await expect(modelSelect).toHaveValue('producer');
  });

  test('should allow entering lyrics', async ({ page }) => {
    await navigateToMusicTab(page);

    const lyricsTextarea = page.locator('#music-lyrics');
    const lyrics = 'La la la, beautiful day';
    await lyricsTextarea.fill(lyrics);
    await expect(lyricsTextarea).toHaveValue(lyrics);
  });

  test('should allow toggling instrumental checkbox', async ({ page }) => {
    await navigateToMusicTab(page);

    const instrumentalCheckbox = page.locator('#music-instrumental');

    // Initially unchecked
    await expect(instrumentalCheckbox).not.toBeChecked();

    // Check it
    await instrumentalCheckbox.check();
    await expect(instrumentalCheckbox).toBeChecked();

    // Uncheck it
    await instrumentalCheckbox.uncheck();
    await expect(instrumentalCheckbox).not.toBeChecked();
  });

  test('should allow filling complete form', async ({ page }) => {
    await navigateToMusicTab(page);

    await fillMusicForm(page, {
      mood: 'relaxing',
      style: 'ambient',
      duration: 45,
      model: 'nuro',
      lyrics: 'Peaceful sounds',
      instrumental: true,
    });

    await expect(page.locator('#music-mood')).toHaveValue('relaxing');
    await expect(page.locator('#music-style')).toHaveValue('ambient');
    await expect(page.locator('#music-duration')).toHaveValue('45');
    await expect(page.locator('#music-model')).toHaveValue('nuro');
    await expect(page.locator('#music-lyrics')).toHaveValue('Peaceful sounds');
    await expect(page.locator('#music-instrumental')).toBeChecked();
  });
});

// ============================================================================
// Test Suite: Successful Music Generation Flow
// ============================================================================

test.describe('Music Generation UI - Success Flow', () => {
  test('should show loading spinner when form is submitted', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const loadingContainer = page.locator('#music-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    const loadingText = page.locator('#music-loading .loading-text');
    await expect(loadingText).toContainText(/Generating/i);

    const spinner = page.locator('#music-loading .loading-spinner');
    await expect(spinner).toBeVisible();
  });

  test('should show progress bar during generation', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const loadingContainer = page.locator('#music-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    const progressBar = page.locator('.progress-bar');
    await expect(progressBar).toBeVisible();

    const progressFill = page.locator('#music-progress');
    await expect(progressFill).toBeVisible();
  });

  test('should successfully create job and complete music generation', async ({ page }) => {
    await navigateToMusicTab(page);
    const jobId = 'test-job-456';
    await mockSuccessfulJobCreation(page, jobId);
    await mockCompletedJobStatus(page, jobId);

    await fillMusicForm(page, {
      mood: 'uplifting',
      style: 'pop',
      duration: 30,
    });
    await submitMusicForm(page);

    // Wait for music generation to complete
    await waitForMusicGeneration(page);

    // Verify result area is visible
    const resultArea = page.locator('#music-result');
    await expect(resultArea).toBeVisible();

    // Verify audio player is displayed
    const audioPlayer = page.locator('#audio-player');
    await expect(audioPlayer).toBeVisible();

    // Verify job ID is displayed
    const jobIdDisplay = page.locator('#music-job-id');
    await expect(jobIdDisplay).toContainText(jobId);
  });

  test('should poll job status and update progress', async ({ page }) => {
    await navigateToMusicTab(page);
    const jobId = 'test-job-789';
    await mockSuccessfulJobCreation(page, jobId);
    await mockProcessingJobStatus(page, jobId);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    // Wait for loading to appear
    const loadingContainer = page.locator('#music-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    // Progress bar should be updating
    const progressFill = page.locator('#music-progress');
    await expect(progressFill).toBeVisible();

    // Wait for completion
    await waitForMusicGeneration(page);

    // Verify completed
    const resultArea = page.locator('#music-result');
    await expect(resultArea).toBeVisible();
  });

  test('should display download button after successful generation', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);
    await waitForMusicGeneration(page);

    const downloadButton = page.locator('#music-download');
    await expect(downloadButton).toBeVisible();
    await expect(downloadButton).toContainText(/Download/i);
  });

  test('should hide loading state when music is ready', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    await waitForMusicGeneration(page);

    const loadingContainer = page.locator('#music-loading');
    await expect(loadingContainer).toBeHidden();
  });

  test('should display audio player with correct source', async ({ page }) => {
    await navigateToMusicTab(page);
    const jobId = 'test-job-audio';
    await mockSuccessfulJobCreation(page, jobId);
    await mockCompletedJobStatus(page, jobId);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);
    await waitForMusicGeneration(page);

    const audioPlayer = page.locator('#audio-player');
    const audioSource = page.locator('#audio-source');

    await expect(audioPlayer).toBeVisible();
    await expect(audioSource).toHaveAttribute('src', 'https://example.com/music.mp3');
  });

  test('should generate music with different parameters consecutively', async ({ page }) => {
    await navigateToMusicTab(page);

    // First generation
    const jobId1 = 'job-1';
    await mockSuccessfulJobCreation(page, jobId1);
    await mockCompletedJobStatus(page, jobId1);

    await fillMusicForm(page, { mood: 'happy', duration: 30 });
    await submitMusicForm(page);
    await waitForMusicGeneration(page);

    const jobIdDisplay = page.locator('#music-job-id');
    await expect(jobIdDisplay).toContainText(jobId1);

    // Second generation
    const jobId2 = 'job-2';
    await mockSuccessfulJobCreation(page, jobId2);
    await mockCompletedJobStatus(page, jobId2);

    const moodInput = page.locator('#music-mood');
    await moodInput.clear();
    await fillMusicForm(page, { mood: 'sad', duration: 45 });
    await submitMusicForm(page);
    await waitForMusicGeneration(page);

    await expect(jobIdDisplay).toContainText(jobId2);
  });
});

// ============================================================================
// Test Suite: Error Handling
// ============================================================================

test.describe('Music Generation UI - Error Handling', () => {
  test('should display error message when API returns error', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockErrorResponse(page, 'INVALID_PARAMS', 'Invalid music parameters', 400);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const loadingContainer = page.locator('#music-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    const errorArea = page.locator('#music-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/invalid/i);

    await expect(loadingContainer).toBeHidden();

    const resultArea = page.locator('#music-result');
    await expect(resultArea).toBeHidden();
  });

  test('should handle job failure during polling', async ({ page }) => {
    await navigateToMusicTab(page);
    const jobId = 'failed-job';
    await mockSuccessfulJobCreation(page, jobId);
    await mockJobStatusError(page, jobId, 'Music generation failed due to invalid parameters');

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const errorArea = page.locator('#music-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/failed/i);

    const loadingContainer = page.locator('#music-loading');
    await expect(loadingContainer).toBeHidden();
  });

  test('should handle rate limit error', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockErrorResponse(
      page,
      'RATE_LIMIT_EXCEEDED',
      'Too many requests. Please try again later.',
      429
    );

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const errorArea = page.locator('#music-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/rate limit|too many/i);
  });

  test('should handle service unavailable error', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockErrorResponse(
      page,
      'SERVICE_UNAVAILABLE',
      'The music generation service is temporarily unavailable',
      503
    );

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const errorArea = page.locator('#music-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/unavailable/i);
  });

  test('should handle network error gracefully', async ({ page }) => {
    await navigateToMusicTab(page);
    await page.route('**/api/generate-music', (route) => route.abort('failed'));

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const errorArea = page.locator('#music-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
  });

  test('should clear previous error when submitting new request', async ({ page }) => {
    await navigateToMusicTab(page);

    // First request with error
    await mockErrorResponse(page, 'INVALID_PARAMS', 'Invalid parameters', 400);
    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const errorArea = page.locator('#music-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });

    // Second request with success
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    const durationInput = page.locator('#music-duration');
    await durationInput.clear();
    await fillMusicForm(page, { duration: 45 });
    await submitMusicForm(page);

    // Error should be hidden
    await expect(errorArea).toBeHidden();
  });

  test('should handle timeout error', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockErrorResponse(
      page,
      'TIMEOUT',
      'Request timed out. Please try again.',
      408
    );

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const errorArea = page.locator('#music-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/timeout/i);
  });
});

// ============================================================================
// Test Suite: Progress Bar Updates
// ============================================================================

test.describe('Music Generation UI - Progress Bar', () => {
  test('should show progress bar during job processing', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockProcessingJobStatus(page);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const loadingContainer = page.locator('#music-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    const progressBar = page.locator('.progress-bar');
    await expect(progressBar).toBeVisible();
  });

  test('should update progress bar during polling', async ({ page }) => {
    await navigateToMusicTab(page);
    const jobId = 'progress-job';
    await mockSuccessfulJobCreation(page, jobId);
    await mockProcessingJobStatus(page, jobId);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const progressFill = page.locator('#music-progress');
    await expect(progressFill).toBeVisible();

    // Wait for some polling to occur
    await page.waitForTimeout(POLL_INTERVAL + 1000);

    // Progress should still be visible while processing
    await expect(progressFill).toBeVisible();
  });

  test('should reach 100% progress on completion', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    await waitForMusicGeneration(page);

    // Progress should be at 100% (width: 100%)
    const progressFill = page.locator('#music-progress');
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

test.describe('Music Generation UI - Edge Cases', () => {
  test('should handle minimum duration value', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillMusicForm(page, { duration: 10 });
    await submitMusicForm(page);
    await waitForMusicGeneration(page);

    const resultArea = page.locator('#music-result');
    await expect(resultArea).toBeVisible();
  });

  test('should handle maximum duration value', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillMusicForm(page, { duration: 180 });
    await submitMusicForm(page);
    await waitForMusicGeneration(page);

    const resultArea = page.locator('#music-result');
    await expect(resultArea).toBeVisible();
  });

  test('should handle special characters in lyrics', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    const specialLyrics = 'La la la "with quotes", symbols: @#$%, emoji 🎵';
    await fillMusicForm(page, {
      duration: 30,
      lyrics: specialLyrics,
    });
    await submitMusicForm(page);
    await waitForMusicGeneration(page);

    const resultArea = page.locator('#music-result');
    await expect(resultArea).toBeVisible();
  });

  test('should handle unicode characters in fields', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);
    await mockCompletedJobStatus(page);

    await fillMusicForm(page, {
      mood: '日本語の気分',
      style: 'J-Pop',
      duration: 30,
    });
    await submitMusicForm(page);
    await waitForMusicGeneration(page);

    const resultArea = page.locator('#music-result');
    await expect(resultArea).toBeVisible();
  });

  test('should disable submit button while generating', async ({ page }) => {
    await navigateToMusicTab(page);
    await mockSuccessfulJobCreation(page);

    // Mock a slow status response
    await page.route('**/api/generate-music/status/**', async (route) => {
      await page.waitForTimeout(2000);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            jobId: 'test-job',
            status: 'completed',
            result: {
              audioUrl: 'https://example.com/music.mp3',
              duration: 30,
            },
          },
        }),
      });
    });

    await fillMusicForm(page, { duration: 30 });
    await submitMusicForm(page);

    const submitButton = page.locator('#form-music button[type="submit"]');
    await expect(submitButton).toBeDisabled();
  });
});

// ============================================================================
// Test Suite: Accessibility
// ============================================================================

test.describe('Music Generation UI - Accessibility', () => {
  test('should have proper ARIA labels', async ({ page }) => {
    await navigateToMusicTab(page);

    const durationInput = page.locator('#music-duration');
    await expect(durationInput).toHaveAttribute('aria-required', 'true');

    const errorArea = page.locator('#music-error');
    await expect(errorArea).toHaveAttribute('role', 'alert');
  });

  test('should be keyboard navigable', async ({ page }) => {
    await navigateToMusicTab(page);

    // Tab through form fields
    await page.keyboard.press('Tab');
    const moodInput = page.locator('#music-mood');
    await expect(moodInput).toBeFocused();

    await page.keyboard.type('happy');
    await expect(moodInput).toHaveValue('happy');
  });

  test('should have descriptive hints for form fields', async ({ page }) => {
    await navigateToMusicTab(page);

    const moodHint = page.locator('#music-mood-hint');
    await expect(moodHint).toBeVisible();
    await expect(moodHint).toContainText(/mood/i);

    const styleHint = page.locator('#music-style-hint');
    await expect(styleHint).toBeVisible();
    await expect(styleHint).toContainText(/genre|style/i);

    const lyricsHint = page.locator('#music-lyrics-hint');
    await expect(lyricsHint).toBeVisible();
    await expect(lyricsHint).toContainText(/lyrics/i);
  });
});
