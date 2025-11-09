/**
 * E2E Tests for Image Generation Tab in Testing UI
 *
 * Tests the complete user flow for image generation through the web UI:
 * - Form interaction and validation
 * - Loading states
 * - Successful image generation
 * - Error handling
 * - Image display and download
 *
 * @see public/index.html
 * @see public/app.js
 * @see netlify/functions/generate-image.ts
 */

import { test, expect, type Page } from '@playwright/test';

// ============================================================================
// Constants
// ============================================================================

const IMAGE_GENERATION_TIMEOUT = 30000; // 30 seconds for image generation
const SHORT_TIMEOUT = 5000; // 5 seconds for UI interactions

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Navigate to the UI and ensure the image tab is active
 */
async function navigateToImageTab(page: Page) {
  await page.goto('/');
  await expect(page).toHaveTitle(/AI Media Generation/);

  // Verify image tab is active by default
  const imageTab = page.locator('#tab-image');
  await expect(imageTab).toHaveClass(/active/);
}

/**
 * Fill the image generation form with a prompt
 */
async function fillImageForm(page: Page, prompt: string) {
  const promptTextarea = page.locator('#image-prompt');
  await promptTextarea.fill(prompt);
}

/**
 * Submit the image generation form
 */
async function submitImageForm(page: Page) {
  const submitButton = page.locator('#form-image button[type="submit"]');
  await submitButton.click();
}

/**
 * Wait for image generation to complete
 */
async function waitForImageGeneration(page: Page) {
  // Wait for loading state to appear
  const loadingContainer = page.locator('#image-loading');
  await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

  // Wait for result area to appear (loading should hide)
  const resultArea = page.locator('#image-result');
  await expect(resultArea).toBeVisible({ timeout: IMAGE_GENERATION_TIMEOUT });

  // Ensure loading is hidden
  await expect(loadingContainer).toBeHidden();
}

/**
 * Mock the API response for successful image generation
 */
async function mockSuccessfulImageGeneration(page: Page) {
  await page.route('**/api/generate-image', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        mimeType: 'image/png',
        generatedAt: new Date().toISOString(),
      }),
    });
  });
}

/**
 * Mock the API response for error scenarios
 */
async function mockErrorResponse(page: Page, errorCode: string, message: string, statusCode: number = 400) {
  await page.route('**/api/generate-image', async (route) => {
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

// ============================================================================
// Test Suite: UI Loading and Navigation
// ============================================================================

test.describe('Image Generation UI - Page Load', () => {
  test('should load the UI with image tab active by default', async ({ page }) => {
    await page.goto('/');

    // Check page title
    await expect(page).toHaveTitle(/AI Media Generation/);

    // Verify image tab is active
    const imageTab = page.locator('#tab-image');
    await expect(imageTab).toHaveClass(/active/);
    await expect(imageTab).toHaveAttribute('aria-selected', 'true');

    // Verify image panel is visible
    const imagePanel = page.locator('#panel-image');
    await expect(imagePanel).toBeVisible();
    await expect(imagePanel).toHaveClass(/active/);
  });

  test('should display the image generation form', async ({ page }) => {
    await navigateToImageTab(page);

    // Check form elements
    const form = page.locator('#form-image');
    await expect(form).toBeVisible();

    const promptTextarea = page.locator('#image-prompt');
    await expect(promptTextarea).toBeVisible();
    await expect(promptTextarea).toHaveAttribute('required');

    const submitButton = form.locator('button[type="submit"]');
    await expect(submitButton).toBeVisible();
    await expect(submitButton).toContainText('Generate Image');
  });

  test('should not show loading or result areas initially', async ({ page }) => {
    await navigateToImageTab(page);

    const loadingContainer = page.locator('#image-loading');
    const resultArea = page.locator('#image-result');
    const errorArea = page.locator('#image-error');

    await expect(loadingContainer).toBeHidden();
    await expect(resultArea).toBeHidden();
    await expect(errorArea).toBeHidden();
  });
});

// ============================================================================
// Test Suite: Form Interaction
// ============================================================================

test.describe('Image Generation UI - Form Interaction', () => {
  test('should allow typing in the prompt textarea', async ({ page }) => {
    await navigateToImageTab(page);

    const promptTextarea = page.locator('#image-prompt');
    const testPrompt = 'A beautiful sunset over the ocean';

    await promptTextarea.fill(testPrompt);
    await expect(promptTextarea).toHaveValue(testPrompt);
  });

  test('should show placeholder text in empty prompt field', async ({ page }) => {
    await navigateToImageTab(page);

    const promptTextarea = page.locator('#image-prompt');
    await expect(promptTextarea).toHaveAttribute('placeholder', /Describe the image/);
  });

  test('should prevent form submission with empty prompt', async ({ page }) => {
    await navigateToImageTab(page);

    const form = page.locator('#form-image');
    const promptTextarea = page.locator('#image-prompt');

    // Clear the textarea (should be empty by default)
    await promptTextarea.clear();

    // Try to submit - browser validation should prevent it
    const submitButton = form.locator('button[type="submit"]');
    await submitButton.click();

    // Form should show validation message (browser native)
    const validationMessage = await promptTextarea.evaluate((el: HTMLTextAreaElement) => el.validationMessage);
    expect(validationMessage).toBeTruthy();
  });

  test('should accept long prompts within character limit', async ({ page }) => {
    await navigateToImageTab(page);

    const promptTextarea = page.locator('#image-prompt');
    const longPrompt = 'A'.repeat(500); // 500 characters

    await promptTextarea.fill(longPrompt);
    await expect(promptTextarea).toHaveValue(longPrompt);
  });
});

// ============================================================================
// Test Suite: Successful Image Generation Flow
// ============================================================================

test.describe('Image Generation UI - Success Flow', () => {
  test('should show loading spinner when form is submitted', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    // Fill and submit form
    await fillImageForm(page, 'A serene mountain landscape');

    // Check loading state appears before submitting
    await submitImageForm(page);

    const loadingContainer = page.locator('#image-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    // Verify loading text
    const loadingText = page.locator('#image-loading .loading-text');
    await expect(loadingText).toContainText(/Generating/i);

    // Verify loading spinner is present
    const spinner = page.locator('#image-loading .loading-spinner');
    await expect(spinner).toBeVisible();
  });

  test('should successfully generate and display image', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    // Fill and submit form
    await fillImageForm(page, 'A magical forest with glowing mushrooms');
    await submitImageForm(page);

    // Wait for image generation to complete
    await waitForImageGeneration(page);

    // Verify result area is visible
    const resultArea = page.locator('#image-result');
    await expect(resultArea).toBeVisible();

    // Verify image is displayed
    const imageDisplay = page.locator('#image-display');
    await expect(imageDisplay).toBeVisible();

    // Verify image has src attribute with base64 data
    const imageSrc = await imageDisplay.getAttribute('src');
    expect(imageSrc).toContain('data:image/');
    expect(imageSrc).toContain('base64,');
  });

  test('should display download button after successful generation', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    await fillImageForm(page, 'A futuristic cityscape at night');
    await submitImageForm(page);
    await waitForImageGeneration(page);

    // Verify download button is visible
    const downloadButton = page.locator('#image-download');
    await expect(downloadButton).toBeVisible();
    await expect(downloadButton).toContainText(/Download/i);
  });

  test('should hide loading state when image is ready', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    await fillImageForm(page, 'A colorful abstract painting');
    await submitImageForm(page);

    // Wait for generation to complete
    await waitForImageGeneration(page);

    // Verify loading is hidden
    const loadingContainer = page.locator('#image-loading');
    await expect(loadingContainer).toBeHidden();
  });

  test('should generate image with different prompts consecutively', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    // First generation
    await fillImageForm(page, 'A red apple');
    await submitImageForm(page);
    await waitForImageGeneration(page);

    const imageDisplay = page.locator('#image-display');
    const firstImage = await imageDisplay.getAttribute('src');
    expect(firstImage).toBeTruthy();

    // Mock second generation (same mock for simplicity in E2E)
    await mockSuccessfulImageGeneration(page);

    // Second generation
    const promptTextarea = page.locator('#image-prompt');
    await promptTextarea.clear();
    await fillImageForm(page, 'A blue sky');
    await submitImageForm(page);
    await waitForImageGeneration(page);

    const secondImage = await imageDisplay.getAttribute('src');
    expect(secondImage).toBeTruthy();
  });

  test('should display image inline without opening new tab', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    await fillImageForm(page, 'A peaceful garden');
    await submitImageForm(page);
    await waitForImageGeneration(page);

    // Verify image is in the same page
    const imageDisplay = page.locator('#image-display');
    await expect(imageDisplay).toBeVisible();

    // Image should be within the result area
    const resultArea = page.locator('#image-result');
    const imageInResult = resultArea.locator('#image-display');
    await expect(imageInResult).toBeVisible();
  });
});

// ============================================================================
// Test Suite: Error Handling
// ============================================================================

test.describe('Image Generation UI - Error Handling', () => {
  test('should display error message when API returns error', async ({ page }) => {
    await navigateToImageTab(page);
    await mockErrorResponse(page, 'INVALID_PROMPT', 'Prompt is invalid', 400);

    await fillImageForm(page, 'Test prompt');
    await submitImageForm(page);

    // Wait for loading to appear and disappear
    const loadingContainer = page.locator('#image-loading');
    await expect(loadingContainer).toBeVisible({ timeout: SHORT_TIMEOUT });

    // Error should appear
    const errorArea = page.locator('#image-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/invalid/i);

    // Loading should be hidden
    await expect(loadingContainer).toBeHidden();

    // Result area should remain hidden
    const resultArea = page.locator('#image-result');
    await expect(resultArea).toBeHidden();
  });

  test('should handle content policy violation error', async ({ page }) => {
    await navigateToImageTab(page);
    await mockErrorResponse(
      page,
      'CONTENT_POLICY_VIOLATION',
      'The request contains content that violates our content policy',
      400
    );

    await fillImageForm(page, 'Inappropriate content');
    await submitImageForm(page);

    const errorArea = page.locator('#image-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/policy/i);
  });

  test('should handle rate limit error', async ({ page }) => {
    await navigateToImageTab(page);
    await mockErrorResponse(
      page,
      'RATE_LIMIT_EXCEEDED',
      'Too many requests. Please try again later.',
      429
    );

    await fillImageForm(page, 'Valid prompt');
    await submitImageForm(page);

    const errorArea = page.locator('#image-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/rate limit|too many/i);
  });

  test('should handle service unavailable error', async ({ page }) => {
    await navigateToImageTab(page);
    await mockErrorResponse(
      page,
      'SERVICE_UNAVAILABLE',
      'The service is temporarily unavailable',
      503
    );

    await fillImageForm(page, 'Beautiful landscape');
    await submitImageForm(page);

    const errorArea = page.locator('#image-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/unavailable/i);
  });

  test('should handle network error gracefully', async ({ page }) => {
    await navigateToImageTab(page);

    // Mock network failure
    await page.route('**/api/generate-image', (route) => route.abort('failed'));

    await fillImageForm(page, 'Test prompt');
    await submitImageForm(page);

    // Error should appear
    const errorArea = page.locator('#image-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
  });

  test('should clear previous error when submitting new request', async ({ page }) => {
    await navigateToImageTab(page);

    // First request with error
    await mockErrorResponse(page, 'INVALID_PROMPT', 'Invalid prompt', 400);
    await fillImageForm(page, 'Test');
    await submitImageForm(page);

    const errorArea = page.locator('#image-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });

    // Second request with success
    await mockSuccessfulImageGeneration(page);
    const promptTextarea = page.locator('#image-prompt');
    await promptTextarea.clear();
    await fillImageForm(page, 'Valid prompt');
    await submitImageForm(page);

    // Error should be hidden
    await expect(errorArea).toBeHidden();
  });

  test('should handle timeout error', async ({ page }) => {
    await navigateToImageTab(page);
    await mockErrorResponse(
      page,
      'TIMEOUT',
      'Request timed out. Please try again.',
      408
    );

    await fillImageForm(page, 'Complex prompt');
    await submitImageForm(page);

    const errorArea = page.locator('#image-error');
    await expect(errorArea).toBeVisible({ timeout: SHORT_TIMEOUT });
    await expect(errorArea).toContainText(/timeout/i);
  });
});

// ============================================================================
// Test Suite: Edge Cases
// ============================================================================

test.describe('Image Generation UI - Edge Cases', () => {
  test('should handle special characters in prompt', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    const specialPrompt = 'A cat with "quotes", symbols: @#$%^&*(), and emoji 🎨';
    await fillImageForm(page, specialPrompt);
    await submitImageForm(page);
    await waitForImageGeneration(page);

    const resultArea = page.locator('#image-result');
    await expect(resultArea).toBeVisible();
  });

  test('should handle unicode characters in prompt', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    const unicodePrompt = '日本語のプロンプト - Generate a sakura tree';
    await fillImageForm(page, unicodePrompt);
    await submitImageForm(page);
    await waitForImageGeneration(page);

    const resultArea = page.locator('#image-result');
    await expect(resultArea).toBeVisible();
  });

  test('should handle very long prompts', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    const longPrompt = 'A'.repeat(1000); // Maximum allowed length
    await fillImageForm(page, longPrompt);
    await submitImageForm(page);
    await waitForImageGeneration(page);

    const resultArea = page.locator('#image-result');
    await expect(resultArea).toBeVisible();
  });

  test('should disable submit button while generating', async ({ page }) => {
    await navigateToImageTab(page);

    // Mock a slow response
    await page.route('**/api/generate-image', async (route) => {
      await page.waitForTimeout(2000); // 2 second delay
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          mimeType: 'image/png',
          generatedAt: new Date().toISOString(),
        }),
      });
    });

    await fillImageForm(page, 'Test prompt');
    await submitImageForm(page);

    // Button should be disabled while loading
    const submitButton = page.locator('#form-image button[type="submit"]');
    await expect(submitButton).toBeDisabled();
  });
});

// ============================================================================
// Test Suite: Accessibility
// ============================================================================

test.describe('Image Generation UI - Accessibility', () => {
  test('should have proper ARIA labels', async ({ page }) => {
    await navigateToImageTab(page);

    const form = page.locator('#form-image');
    const promptTextarea = page.locator('#image-prompt');

    await expect(promptTextarea).toHaveAttribute('aria-required', 'true');

    const errorArea = page.locator('#image-error');
    await expect(errorArea).toHaveAttribute('role', 'alert');
  });

  test('should be keyboard navigable', async ({ page }) => {
    await navigateToImageTab(page);

    // Focus on prompt textarea using Tab
    await page.keyboard.press('Tab');
    const promptTextarea = page.locator('#image-prompt');
    await expect(promptTextarea).toBeFocused();

    // Type using keyboard
    await page.keyboard.type('A beautiful sunset');
    await expect(promptTextarea).toHaveValue('A beautiful sunset');
  });

  test('should have descriptive alt text for generated image', async ({ page }) => {
    await navigateToImageTab(page);
    await mockSuccessfulImageGeneration(page);

    await fillImageForm(page, 'Test image');
    await submitImageForm(page);
    await waitForImageGeneration(page);

    const imageDisplay = page.locator('#image-display');
    const altText = await imageDisplay.getAttribute('alt');
    expect(altText).toBeTruthy();
    expect(altText).toContain('Generated');
  });
});
