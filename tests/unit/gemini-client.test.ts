/**
 * Unit Tests for Gemini API Client
 *
 * Tests for:
 * - Successful image generation
 * - API error handling (400, 401, 429, 500, 503)
 * - Retry logic with exponential backoff
 * - Timeout handling
 * - Base64 image extraction
 * - Error mapping from Gemini SDK to standard error codes
 * - Model configuration
 *
 * @module tests/unit/gemini-client.test
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import type { ImageGenerationRequest, ImageGenerationResponse } from '@shared/types';

// ============================================================================
// Mock Google Generative AI SDK - MUST be before imports
// ============================================================================

// Mock the @google/generative-ai module with a factory function
const mockGenerateContent = vi.fn();

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: vi.fn(() => ({
    getGenerativeModel: vi.fn(() => ({
      generateContent: mockGenerateContent,
    })),
  })),
}));

// Import after mocking
import { GeminiClient } from '@shared/clients/gemini';
import { ApiError } from '@shared/clients/base-client';

// ============================================================================
// Test Helpers
// ============================================================================

/**
 * Create a mock successful Gemini API response with image data
 */
function createMockImageResponse(
  mimeType: string = 'image/png',
  data: string = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
) {
  return {
    response: Promise.resolve({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data,
                },
              },
            ],
          },
        },
      ],
    }),
  };
}

/**
 * Create a mock Gemini API response without image data
 */
function createMockEmptyResponse() {
  return {
    response: Promise.resolve({
      candidates: [
        {
          content: {
            parts: [
              {
                text: 'No image generated',
              },
            ],
          },
        },
      ],
    }),
  };
}

/**
 * Create a mock Gemini API error
 */
function createMockGeminiError(status: number, message: string = 'API Error') {
  const error: any = new Error(message);
  error.status = status;
  error.statusCode = status;
  error.statusText = `HTTP ${status}`;
  return error;
}

// ============================================================================
// Test Suite
// ============================================================================

describe('GeminiClient', () => {
  let client: GeminiClient;
  const TEST_API_KEY = 'test-api-key-12345';

  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();

    // Create a new client instance
    client = new GeminiClient(TEST_API_KEY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ============================================================================
  // Constructor Tests
  // ============================================================================

  describe('Constructor', () => {
    it('should create a client with API key', () => {
      const newClient = new GeminiClient('my-api-key');
      expect(newClient).toBeInstanceOf(GeminiClient);
      expect(newClient.getModel()).toBe('gemini-1.5-flash');
    });

    it('should use default configuration', () => {
      const newClient = new GeminiClient('test-key');
      expect(newClient.getModel()).toBe('gemini-1.5-flash');
    });

    it('should accept custom timeout configuration', () => {
      const newClient = new GeminiClient('test-key', {
        timeoutMs: 60000,
      });
      expect(newClient).toBeInstanceOf(GeminiClient);
    });

    it('should accept custom retry configuration', () => {
      const newClient = new GeminiClient('test-key', {
        retryConfig: {
          maxRetries: 5,
          initialDelayMs: 500,
          maxDelayMs: 10000,
          backoffMultiplier: 3,
        },
      });
      expect(newClient).toBeInstanceOf(GeminiClient);
    });
  });

  // ============================================================================
  // Model Configuration Tests
  // ============================================================================

  describe('Model Configuration', () => {
    it('should use default model gemini-1.5-flash', () => {
      expect(client.getModel()).toBe('gemini-1.5-flash');
    });

    it('should allow changing the model', () => {
      client.setModel('gemini-1.5-pro');
      expect(client.getModel()).toBe('gemini-1.5-pro');
    });

    it('should persist model changes', () => {
      client.setModel('gemini-1.5-pro');
      expect(client.getModel()).toBe('gemini-1.5-pro');

      client.setModel('gemini-1.5-flash');
      expect(client.getModel()).toBe('gemini-1.5-flash');
    });
  });

  // ============================================================================
  // Successful Image Generation Tests
  // ============================================================================

  describe('generateImage - Success', () => {
    it('should generate image successfully with valid prompt', async () => {
      const mockResponse = createMockImageResponse();
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      const request: ImageGenerationRequest = {
        prompt: 'A beautiful sunset over the ocean',
      };

      const result = await client.generateImage(request);

      expect(result.success).toBe(true);
      expect(result.image).toContain('data:image/png;base64,');
      expect(result.mimeType).toBe('image/png');
      expect(result.generatedAt).toBeDefined();
      expect(new Date(result.generatedAt).getTime()).toBeGreaterThan(0);
    });

    it('should include base64-encoded image data with data URL prefix', async () => {
      const testData = 'base64EncodedImageData123';
      const mockResponse = createMockImageResponse('image/jpeg', testData);
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      const request: ImageGenerationRequest = {
        prompt: 'Test prompt',
      };

      const result = await client.generateImage(request);

      expect(result.image).toBe(`data:image/jpeg;base64,${testData}`);
      expect(result.mimeType).toBe('image/jpeg');
    });

    it('should handle different image MIME types', async () => {
      const mimeTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

      for (const mimeType of mimeTypes) {
        mockGenerateContent.mockResolvedValueOnce(
          createMockImageResponse(mimeType, 'testData')
        );

        const result = await client.generateImage({ prompt: 'Test' });

        expect(result.mimeType).toBe(mimeType);
        expect(result.image).toContain(`data:${mimeType};base64,`);
      }
    });

    it('should include ISO 8601 timestamp', async () => {
      const mockResponse = createMockImageResponse();
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      const result = await client.generateImage({ prompt: 'Test' });

      // Verify ISO 8601 format
      expect(result.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

      // Verify it's a recent timestamp (within last 5 seconds)
      const generatedTime = new Date(result.generatedAt).getTime();
      const now = Date.now();
      expect(now - generatedTime).toBeLessThan(5000);
    });

    it('should call Gemini API with correct prompt', async () => {
      const mockResponse = createMockImageResponse();
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      const prompt = 'A majestic mountain landscape';
      await client.generateImage({ prompt });

      expect(mockGenerateContent).toHaveBeenCalledWith(prompt);
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it('should use configured model', async () => {
      const mockResponse = createMockImageResponse();
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      client.setModel('gemini-1.5-pro');
      const result = await client.generateImage({ prompt: 'Test' });

      // Verify the image was generated successfully (model was used correctly)
      expect(result.success).toBe(true);
      expect(mockGenerateContent).toHaveBeenCalledWith('Test');
    });
  });

  // ============================================================================
  // Base64 Image Extraction Tests
  // ============================================================================

  describe('Base64 Image Extraction', () => {
    it('should extract image data from valid response', async () => {
      const mockResponse = createMockImageResponse('image/png', 'validBase64Data');
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      const result = await client.generateImage({ prompt: 'Test' });

      expect(result.image).toContain('validBase64Data');
    });

    it('should throw error when response has no candidates', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        response: Promise.resolve({ candidates: [] }),
      });

      await expect(client.generateImage({ prompt: 'Test' })).rejects.toThrow(ApiError);
    });

    it('should throw error when response has no image data', async () => {
      const mockResponse = createMockEmptyResponse();
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      await expect(client.generateImage({ prompt: 'Test' })).rejects.toThrow(ApiError);
    });

    it('should throw error when response structure is invalid', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        response: Promise.resolve({}),
      });

      await expect(client.generateImage({ prompt: 'Test' })).rejects.toThrow(ApiError);
    });

    it('should handle response with multiple parts and find image', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        response: Promise.resolve({
          candidates: [
            {
              content: {
                parts: [
                  { text: 'Some text' },
                  { inlineData: { mimeType: 'image/png', data: 'imageData' } },
                  { text: 'More text' },
                ],
              },
            },
          ],
        }),
      });

      const result = await client.generateImage({ prompt: 'Test' });
      expect(result.image).toContain('imageData');
    });
  });

  // ============================================================================
  // API Error Handling Tests
  // ============================================================================

  describe('API Error Handling', () => {
    // For retryable errors, we need to set them up to fail all retry attempts
    it('should handle 400 Bad Request error', async () => {
      const error = createMockGeminiError(400, 'Invalid prompt format');
      mockGenerateContent.mockRejectedValueOnce(error);

      try {
        await client.generateImage({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(400);
        expect(apiError.details.errorCode).toBe('INVALID_PARAMETERS');
        expect(apiError.details.retryable).toBe(false);
        expect(apiError.details.message).toContain('Invalid prompt format');
      }
    });

    it('should handle 401 Unauthorized error', async () => {
      const error = createMockGeminiError(401, 'Invalid API key');
      mockGenerateContent.mockRejectedValueOnce(error);

      try {
        await client.generateImage({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(401);
        expect(apiError.details.errorCode).toBe('UNAUTHORIZED');
        expect(apiError.details.retryable).toBe(false);
        expect(apiError.details.message).toContain('Invalid API key');
      }
    });

    it('should handle 403 Forbidden error as unauthorized', async () => {
      const error = createMockGeminiError(403, 'Access forbidden');
      mockGenerateContent.mockRejectedValueOnce(error);

      try {
        await client.generateImage({ prompt: 'Test' });
      } catch (e) {
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(403);
        expect(apiError.details.errorCode).toBe('UNAUTHORIZED');
        expect(apiError.details.retryable).toBe(false);
      }
    });

    it('should handle 429 Rate Limit error', async () => {
      const error = createMockGeminiError(429, 'Rate limit exceeded');
      // Mock to reject for all retry attempts (1 initial + 3 retries = 4 total)
      mockGenerateContent.mockRejectedValue(error);

      try {
        await client.generateImage({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(429);
        expect(apiError.details.errorCode).toBe('RATE_LIMIT_EXCEEDED');
        expect(apiError.details.retryable).toBe(true);
        expect(apiError.details.message).toContain('Rate limit exceeded');
      }
    });

    it('should handle 500 Internal Server Error', async () => {
      const error = createMockGeminiError(500, 'Internal server error');
      // Mock to reject for all retry attempts
      mockGenerateContent.mockRejectedValue(error);

      try {
        await client.generateImage({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(500);
        expect(apiError.details.errorCode).toBe('INTERNAL_ERROR');
        expect(apiError.details.retryable).toBe(true);
      }
    });

    it('should handle 503 Service Unavailable error', async () => {
      const error = createMockGeminiError(503, 'Service temporarily unavailable');
      // Mock to reject for all retry attempts
      mockGenerateContent.mockRejectedValue(error);

      try {
        await client.generateImage({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(503);
        expect(apiError.details.errorCode).toBe('SERVICE_UNAVAILABLE');
        expect(apiError.details.retryable).toBe(true);
        expect(apiError.details.message).toContain('Service temporarily unavailable');
      }
    });

    it('should handle 504 Gateway Timeout error', async () => {
      const error = createMockGeminiError(504, 'Gateway timeout');
      // Mock to reject for all retry attempts
      mockGenerateContent.mockRejectedValue(error);

      try {
        await client.generateImage({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(504);
        expect(apiError.details.errorCode).toBe('TIMEOUT');
        expect(apiError.details.retryable).toBe(true);
      }
    });

    it('should mark server errors (5xx) as retryable', async () => {
      const serverErrorCodes = [500, 502, 503, 504];

      for (const statusCode of serverErrorCodes) {
        const error = createMockGeminiError(statusCode);
        // Mock to reject for all retry attempts
        mockGenerateContent.mockRejectedValue(error);

        try {
          await client.generateImage({ prompt: 'Test' });
          expect.fail(`Should have thrown an error for status ${statusCode}`);
        } catch (e) {
          expect(e).toBeInstanceOf(ApiError);
          const apiError = e as ApiError;
          expect(apiError.details.retryable).toBe(true);
        }

        // Reset mock for next iteration
        mockGenerateContent.mockReset();
      }
    });

    it('should mark client errors (4xx) as non-retryable', async () => {
      const clientErrorCodes = [400, 401, 403, 404];

      for (const statusCode of clientErrorCodes) {
        const error = createMockGeminiError(statusCode);
        mockGenerateContent.mockRejectedValueOnce(error);

        try {
          await client.generateImage({ prompt: 'Test' });
        } catch (e) {
          const apiError = e as ApiError;
          expect(apiError.details.retryable).toBe(false);
        }
      }
    });

    it('should handle unknown errors gracefully', async () => {
      const unknownError = new Error('Unknown error occurred');
      mockGenerateContent.mockRejectedValueOnce(unknownError);

      try {
        await client.generateImage({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.errorCode).toBe('INTERNAL_ERROR');
        expect(apiError.details.message).toContain('Unknown error occurred');
      }
    });

    it('should include original error details', async () => {
      const error = createMockGeminiError(500, 'Server error');
      error.additionalInfo = 'debug data';
      // Mock to reject for all retry attempts
      mockGenerateContent.mockRejectedValue(error);

      try {
        await client.generateImage({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.details).toBeDefined();
        expect(apiError.details.details?.originalError).toBeDefined();
      }
    });
  });

  // ============================================================================
  // Retry Logic Tests
  // ============================================================================

  describe('Retry Logic with Exponential Backoff', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should NOT retry on 400 client errors', async () => {
      const error = createMockGeminiError(400, 'Bad request');
      mockGenerateContent.mockRejectedValue(error);

      await expect(client.generateImage({ prompt: 'Test' })).rejects.toThrow();

      // Should only be called once (no retries for client errors)
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it('should NOT retry on 401 unauthorized errors', async () => {
      const error = createMockGeminiError(401, 'Unauthorized');
      mockGenerateContent.mockRejectedValue(error);

      await expect(client.generateImage({ prompt: 'Test' })).rejects.toThrow();

      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it('should retry on 500 server errors', async () => {
      const error = createMockGeminiError(500, 'Internal error');
      mockGenerateContent.mockRejectedValue(error);

      const promise = client.generateImage({ prompt: 'Test' });

      // Fast-forward through retry delays
      await vi.runAllTimersAsync();

      await expect(promise).rejects.toThrow();

      // Should retry 3 times (1 initial + 3 retries)
      expect(mockGenerateContent).toHaveBeenCalledTimes(4);
    });

    it('should retry on 503 service unavailable errors', async () => {
      const error = createMockGeminiError(503, 'Service unavailable');
      mockGenerateContent.mockRejectedValue(error);

      const promise = client.generateImage({ prompt: 'Test' });
      await vi.runAllTimersAsync();

      await expect(promise).rejects.toThrow();
      expect(mockGenerateContent).toHaveBeenCalledTimes(4); // 1 + 3 retries
    });

    it('should succeed after retries if error resolves', async () => {
      const error = createMockGeminiError(503, 'Temporary error');
      const successResponse = createMockImageResponse();

      // Fail twice, then succeed
      mockGenerateContent
        .mockRejectedValueOnce(error)
        .mockRejectedValueOnce(error)
        .mockResolvedValueOnce(successResponse);

      const promise = client.generateImage({ prompt: 'Test' });
      await vi.runAllTimersAsync();

      const result = await promise;

      expect(result.success).toBe(true);
      expect(mockGenerateContent).toHaveBeenCalledTimes(3);
    });

    it('should apply exponential backoff between retries', async () => {
      const client = new GeminiClient(TEST_API_KEY, {
        retryConfig: {
          maxRetries: 3,
          initialDelayMs: 1000,
          maxDelayMs: 30000,
          backoffMultiplier: 2,
        },
      });

      const error = createMockGeminiError(503, 'Service unavailable');
      mockGenerateContent.mockRejectedValue(error);

      const promise = client.generateImage({ prompt: 'Test' });

      // Manually advance timers and verify delays
      // First retry should happen after ~1000ms (with jitter)
      await vi.advanceTimersByTimeAsync(500);
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1000);
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);

      // Second retry should happen after ~2000ms (with jitter)
      await vi.advanceTimersByTimeAsync(2500);
      expect(mockGenerateContent).toHaveBeenCalledTimes(3);

      // Third retry should happen after ~4000ms (with jitter)
      await vi.advanceTimersByTimeAsync(5000);
      expect(mockGenerateContent).toHaveBeenCalledTimes(4);

      await expect(promise).rejects.toThrow();
    });

    it('should respect maxRetries configuration', async () => {
      const client = new GeminiClient(TEST_API_KEY, {
        retryConfig: {
          maxRetries: 2,
          initialDelayMs: 100,
        },
      });

      const error = createMockGeminiError(500, 'Server error');
      mockGenerateContent.mockRejectedValue(error);

      const promise = client.generateImage({ prompt: 'Test' });
      await vi.runAllTimersAsync();

      await expect(promise).rejects.toThrow();

      // Should be called 3 times (1 initial + 2 retries)
      expect(mockGenerateContent).toHaveBeenCalledTimes(3);
    });
  });

  // ============================================================================
  // Timeout Handling Tests
  // ============================================================================

  describe('Timeout Handling', () => {
    it('should handle long-running requests within timeout', async () => {
      const client = new GeminiClient(TEST_API_KEY, {
        timeoutMs: 10000,
      });

      const successResponse = createMockImageResponse();

      // Mock a response that resolves immediately (simulating within timeout)
      mockGenerateContent.mockResolvedValueOnce(successResponse);

      const result = await client.generateImage({ prompt: 'Test' });
      expect(result.success).toBe(true);
    });
  });

  // ============================================================================
  // Edge Cases and Special Scenarios
  // ============================================================================

  describe('Edge Cases', () => {
    it('should handle empty prompt', async () => {
      const mockResponse = createMockImageResponse();
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      const result = await client.generateImage({ prompt: '' });

      expect(result.success).toBe(true);
      expect(mockGenerateContent).toHaveBeenCalledWith('');
    });

    it('should handle very long prompts', async () => {
      const mockResponse = createMockImageResponse();
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      const longPrompt = 'A'.repeat(5000);
      const result = await client.generateImage({ prompt: longPrompt });

      expect(result.success).toBe(true);
      expect(mockGenerateContent).toHaveBeenCalledWith(longPrompt);
    });

    it('should handle special characters in prompt', async () => {
      const mockResponse = createMockImageResponse();
      mockGenerateContent.mockResolvedValueOnce(mockResponse);

      const specialPrompt = 'Test with émojis 🌟 and spëcial çhars!@#$%';
      const result = await client.generateImage({ prompt: specialPrompt });

      expect(result.success).toBe(true);
      expect(mockGenerateContent).toHaveBeenCalledWith(specialPrompt);
    });

    it('should handle concurrent requests', async () => {
      const mockResponse = createMockImageResponse();
      mockGenerateContent.mockResolvedValue(mockResponse);

      const promises = [
        client.generateImage({ prompt: 'Prompt 1' }),
        client.generateImage({ prompt: 'Prompt 2' }),
        client.generateImage({ prompt: 'Prompt 3' }),
      ];

      const results = await Promise.all(promises);

      expect(results).toHaveLength(3);
      results.forEach((result) => {
        expect(result.success).toBe(true);
      });
      expect(mockGenerateContent).toHaveBeenCalledTimes(3);
    });

    it('should maintain separate state for multiple client instances', async () => {
      const client1 = new GeminiClient('key1');
      const client2 = new GeminiClient('key2');

      client1.setModel('gemini-1.5-pro');
      client2.setModel('gemini-1.5-flash');

      expect(client1.getModel()).toBe('gemini-1.5-pro');
      expect(client2.getModel()).toBe('gemini-1.5-flash');
    });
  });
});
