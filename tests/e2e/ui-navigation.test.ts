import { test, expect } from '@playwright/test';

/**
 * E2E Test: Tab Navigation in Testing UI
 *
 * Purpose: Verify that the testing UI loads successfully and all tabs
 * (Image, Music, Video) are accessible and functional.
 *
 * Test Coverage:
 * - UI loads without errors
 * - All 3 tabs are visible
 * - Tab switching works correctly
 * - Active tab state is properly updated
 * - Correct content displays for each tab
 */

test.describe('UI Tab Navigation', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to the testing UI
    await page.goto('/');
  });

  test('should load UI successfully', async ({ page }) => {
    // Verify page loads without errors
    await expect(page).toHaveTitle(/Magic Words API|AI Media Generation/i);

    // Verify main container is visible
    const container = page.locator('.container, #app, main').first();
    await expect(container).toBeVisible();
  });

  test('should display all 3 tabs (Image, Music, Video)', async ({ page }) => {
    // Verify Image tab exists
    const imageTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /image/i }).first();
    await expect(imageTab).toBeVisible();

    // Verify Music tab exists
    const musicTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /music/i }).first();
    await expect(musicTab).toBeVisible();

    // Verify Video tab exists
    const videoTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /video/i }).first();
    await expect(videoTab).toBeVisible();
  });

  test('should have Image tab active by default', async ({ page }) => {
    // Find the Image tab
    const imageTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /image/i }).first();

    // Verify it has active state (check for common active indicators)
    await expect(imageTab).toHaveAttribute('aria-selected', 'true')
      .or(expect(imageTab).toHaveClass(/active|selected|current/))
      .or(expect(imageTab).toHaveAttribute('data-active', 'true'));

    // Verify Image content panel is visible
    const imagePanel = page.locator('[role="tabpanel"], .tab-content, .panel').filter({ hasText: /prompt|generate image/i }).first();
    await expect(imagePanel).toBeVisible();
  });

  test('should switch to Music tab and display music content', async ({ page }) => {
    // Click on Music tab
    const musicTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /music/i }).first();
    await musicTab.click();

    // Wait for tab transition
    await page.waitForTimeout(300);

    // Verify Music tab is now active
    await expect(musicTab).toHaveAttribute('aria-selected', 'true')
      .or(expect(musicTab).toHaveClass(/active|selected|current/))
      .or(expect(musicTab).toHaveAttribute('data-active', 'true'));

    // Verify Music content panel is visible
    const musicPanel = page.locator('[role="tabpanel"], .tab-content, .panel').filter({ hasText: /mood|style|duration|generate music/i }).first();
    await expect(musicPanel).toBeVisible();

    // Verify Image panel is hidden or not visible
    const imagePanel = page.locator('[role="tabpanel"], .tab-content, .panel').filter({ hasText: /prompt|generate image/i }).first();
    await expect(imagePanel).not.toBeVisible();
  });

  test('should switch to Video tab and display video content', async ({ page }) => {
    // Click on Video tab
    const videoTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /video/i }).first();
    await videoTab.click();

    // Wait for tab transition
    await page.waitForTimeout(300);

    // Verify Video tab is now active
    await expect(videoTab).toHaveAttribute('aria-selected', 'true')
      .or(expect(videoTab).toHaveClass(/active|selected|current/))
      .or(expect(videoTab).toHaveAttribute('data-active', 'true'));

    // Verify Video content panel is visible
    const videoPanel = page.locator('[role="tabpanel"], .tab-content, .panel').filter({ hasText: /prompt|duration|webhook|generate video/i }).first();
    await expect(videoPanel).toBeVisible();

    // Verify Image panel is hidden
    const imagePanel = page.locator('[role="tabpanel"], .tab-content, .panel').filter({ hasText: /prompt|generate image/i }).first();
    await expect(imagePanel).not.toBeVisible();
  });

  test('should support switching between all tabs sequentially', async ({ page }) => {
    // Start with Image (default)
    const imageTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /image/i }).first();
    const musicTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /music/i }).first();
    const videoTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /video/i }).first();

    // Image -> Music
    await musicTab.click();
    await page.waitForTimeout(200);
    await expect(musicTab).toHaveAttribute('aria-selected', 'true')
      .or(expect(musicTab).toHaveClass(/active|selected|current/));

    // Music -> Video
    await videoTab.click();
    await page.waitForTimeout(200);
    await expect(videoTab).toHaveAttribute('aria-selected', 'true')
      .or(expect(videoTab).toHaveClass(/active|selected|current/));

    // Video -> Image
    await imageTab.click();
    await page.waitForTimeout(200);
    await expect(imageTab).toHaveAttribute('aria-selected', 'true')
      .or(expect(imageTab).toHaveClass(/active|selected|current/));
  });

  test('should display correct form elements for Image tab', async ({ page }) => {
    const imageTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /image/i }).first();
    await imageTab.click();

    // Verify prompt input exists
    const promptInput = page.locator('input[type="text"], textarea').filter({ hasText: /prompt/i }).or(
      page.locator('input[name*="prompt"], textarea[name*="prompt"]')
    ).first();
    await expect(promptInput).toBeVisible();

    // Verify submit button exists
    const submitButton = page.locator('button[type="submit"]').or(
      page.locator('button').filter({ hasText: /generate/i })
    ).first();
    await expect(submitButton).toBeVisible();
  });

  test('should display correct form elements for Music tab', async ({ page }) => {
    const musicTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /music/i }).first();
    await musicTab.click();

    // Verify music-specific inputs exist (at least one should be present)
    const moodInput = page.locator('input[name*="mood"], select[name*="mood"]').first();
    const styleInput = page.locator('input[name*="style"], select[name*="style"]').first();
    const durationInput = page.locator('input[name*="duration"], select[name*="duration"]').first();

    // At least one music-specific field should exist
    await expect(moodInput.or(styleInput).or(durationInput)).toBeVisible();

    // Verify submit button exists
    const submitButton = page.locator('button[type="submit"]').or(
      page.locator('button').filter({ hasText: /generate/i })
    ).first();
    await expect(submitButton).toBeVisible();
  });

  test('should display correct form elements for Video tab', async ({ page }) => {
    const videoTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /video/i }).first();
    await videoTab.click();

    // Verify prompt input exists
    const promptInput = page.locator('input[type="text"], textarea').filter({ hasText: /prompt/i }).or(
      page.locator('input[name*="prompt"], textarea[name*="prompt"]')
    ).first();
    await expect(promptInput).toBeVisible();

    // Verify submit button exists
    const submitButton = page.locator('button[type="submit"]').or(
      page.locator('button').filter({ hasText: /generate/i })
    ).first();
    await expect(submitButton).toBeVisible();
  });

  test('should maintain smooth transitions when switching tabs', async ({ page }) => {
    const imageTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /image/i }).first();
    const musicTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /music/i }).first();

    // Record time for tab switch
    const startTime = Date.now();
    await musicTab.click();
    const endTime = Date.now();

    // Tab switch should be reasonably fast (< 1 second)
    const switchTime = endTime - startTime;
    expect(switchTime).toBeLessThan(1000);

    // Verify transition completed successfully
    await expect(musicTab).toHaveAttribute('aria-selected', 'true')
      .or(expect(musicTab).toHaveClass(/active|selected|current/));
  });

  test('should be keyboard accessible for tab navigation', async ({ page }) => {
    const imageTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /image/i }).first();
    const musicTab = page.locator('[role="tab"], .tab, button').filter({ hasText: /music/i }).first();

    // Focus on Image tab
    await imageTab.focus();

    // Use keyboard (Tab key) to navigate to Music tab
    await page.keyboard.press('Tab');

    // Verify Music tab is focusable
    await expect(musicTab).toBeFocused()
      .or(expect(musicTab).toHaveAttribute('tabindex', '0'));
  });
});
