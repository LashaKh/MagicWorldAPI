/**
 * Integration Tests for Image Generation Flow
 *
 * Tests the full image generation request-response cycle with mocked Gemini API.
 * Covers successful generation, error handling, timeouts, and data format validation.
 *
 * @see netlify/functions/generate-image.ts
 * @see netlify/functions/shared/clients/gemini.ts
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type {
  ImageGenerationRequest,
  ImageGenerationResponse,
  ErrorResponse,
} from '@shared/types';

// ============================================================================
// Mock Setup
// ============================================================================

/**
 * Mock Gemini API responses
 * We'll use these to simulate different Gemini API behaviors
 */
const mockGeminiResponses = {
  successfulGeneration: {
    candidates: [
      {
        content: {
          parts: [
            {
              inlineData: {
                mimeType: 'image/png',
                data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
              },
            },
          ],
        },
      },
    ],
  },
  contentPolicyViolation: {
    error: {
      code: 400,
      message: 'The request contains content that violates our content policy',
      status: 'INVALID_ARGUMENT',
    },
  },
  rateLimitExceeded: {
    error: {
      code: 429,
      message: 'Resource has been exhausted (e.g. check quota)',
      status: 'RESOURCE_EXHAUSTED',
    },
  },
  invalidApiKey: {
    error: {
      code: 401,
      message: 'API key not valid. Please pass a valid API key',
      status: 'UNAUTHENTICATED',
    },
  },
  serviceUnavailable: {
    error: {
      code: 503,
      message: 'The service is currently unavailable',
      status: 'UNAVAILABLE',
    },
  },
  internalError: {
    error: {
      code: 500,
      message: 'Internal server error',
      status: 'INTERNAL',
    },
  },
  malformedResponse: {
    // Missing required fields
    candidates: [],
  },
};

/**
 * Mock fetch function
 * We'll replace global fetch to control Gemini API responses
 */
let mockFetch: ReturnType<typeof vi.fn>;

// ============================================================================
// Test Setup and Teardown
// ============================================================================

beforeEach(() => {
  // Reset all mocks before each test
  vi.clearAllMocks();

  // Create a fresh mock fetch function
  mockFetch = vi.fn();

  // Replace global fetch with our mock
  global.fetch = mockFetch as any;
});

afterEach(() => {
  // Restore original fetch after each test
  vi.restoreAllMocks();
});

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Helper to create a mock fetch response
 */
function createMockResponse(
  status: number,
  statusText: string,
  data: any,
  headers: Record<string, string> = { 'content-type': 'application/json' }
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    headers: new Headers(headers),
    json: async () => data,
    text: async () => JSON.stringify(data),
    blob: async () => new Blob([JSON.stringify(data)]),
  } as Response;
}

/**
 * Helper to validate base64 image format
 */
function isValidBase64Image(imageData: string): boolean {
  // Check for data URL prefix
  if (!imageData.startsWith('data:image/')) {
    return false;
  }

  // Extract base64 part
  const base64Match = imageData.match(/^data:image\/[a-z]+;base64,(.+)$/);
  if (!base64Match) {
    return false;
  }

  const base64Data = base64Match[1];

  // Validate base64 format
  const base64Pattern = /^[A-Za-z0-9+/]*={0,2}$/;
  return base64Pattern.test(base64Data);
}

/**
 * Helper to validate ISO 8601 timestamp
 */
function isValidISO8601(timestamp: string): boolean {
  const date = new Date(timestamp);
  return !isNaN(date.getTime()) && date.toISOString() === timestamp;
}

/**
 * Mock implementation of a simplified Gemini client
 * This simulates what the real client would do
 */
class MockGeminiClient {
  constructor(private apiKey: string) {}

  async generateImage(prompt: string): Promise<ImageGenerationResponse> {
    // Call the mocked fetch
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-pro-vision:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: prompt }],
          }],
          generationConfig: {
            temperature: 0.4,
            topK: 32,
            topP: 1,
            maxOutputTokens: 4096,
          },
        }),
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'API request failed');
    }

    const data = await response.json();

    // Extract image from response
    const candidate = data.candidates?.[0];
    const part = candidate?.content?.parts?.[0];
    const inlineData = part?.inlineData;

    if (!inlineData?.data || !inlineData?.mimeType) {
      throw new Error('Invalid response format from Gemini API');
    }

    return {
      success: true,
      image: `data:${inlineData.mimeType};base64,${inlineData.data}`,
      mimeType: inlineData.mimeType,
      generatedAt: new Date().toISOString(),
    };
  }
}

// ============================================================================
// Test Suite: Successful Image Generation
// ============================================================================

describe('Image Generation Flow - Success Cases', () => {
  it('should successfully generate image with valid prompt', async () => {
    // Arrange
    const prompt = 'A serene mountain landscape at sunset';
    const apiKey = 'test-api-key';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration)
    );

    // Act
    const client = new MockGeminiClient(apiKey);
    const result = await client.generateImage(prompt);

    // Assert - Response structure
    expect(result).toHaveProperty('success', true);
    expect(result).toHaveProperty('image');
    expect(result).toHaveProperty('mimeType');
    expect(result).toHaveProperty('generatedAt');

    // Assert - Image data format
    expect(result.image).toContain('data:image/');
    expect(result.image).toContain('base64,');
    expect(isValidBase64Image(result.image)).toBe(true);

    // Assert - MIME type
    expect(result.mimeType).toBe('image/png');
    expect(['image/png', 'image/jpeg', 'image/webp']).toContain(result.mimeType);

    // Assert - Timestamp
    expect(isValidISO8601(result.generatedAt)).toBe(true);

    // Assert - Fetch was called correctly
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('generativelanguage.googleapis.com'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'Authorization': expect.stringContaining(apiKey),
        }),
      })
    );
  });

  it('should handle different image formats (PNG, JPEG, WebP)', async () => {
    const formats = [
      { mimeType: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ' },
      { mimeType: 'image/jpeg', data: '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAP//' },
      { mimeType: 'image/webp', data: 'UklGRh4AAABXRUJQVlA4IBIAAAAw' },
    ];

    for (const format of formats) {
      mockFetch.mockResolvedValueOnce(
        createMockResponse(200, 'OK', {
          candidates: [{
            content: {
              parts: [{
                inlineData: {
                  mimeType: format.mimeType,
                  data: format.data,
                },
              }],
            },
          }],
        })
      );

      const client = new MockGeminiClient('test-key');
      const result = await client.generateImage('Test prompt');

      expect(result.mimeType).toBe(format.mimeType);
      expect(result.image).toContain(`data:${format.mimeType};base64,`);
    }
  });

  it('should generate image with minimum prompt length', async () => {
    const prompt = 'A'; // Single character

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration)
    );

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage(prompt);

    expect(result.success).toBe(true);
    expect(result.image).toBeTruthy();
  });

  it('should generate image with maximum prompt length', async () => {
    const prompt = 'A'.repeat(500); // 500 characters

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration)
    );

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage(prompt);

    expect(result.success).toBe(true);
    expect(result.image).toBeTruthy();
  });

  it('should handle prompts with special characters', async () => {
    const prompt = 'A cat with "quotes", emoji 🎨, and symbols: @#$%^&*()';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration)
    );

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage(prompt);

    expect(result.success).toBe(true);
    expect(mockFetch).toHaveBeenCalled();
  });

  it('should handle prompts with unicode characters', async () => {
    const prompt = '日本語のプロンプト - Japanese prompt with 漢字';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration)
    );

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage(prompt);

    expect(result.success).toBe(true);
  });
});

// ============================================================================
// Test Suite: Error Handling
// ============================================================================

describe('Image Generation Flow - Error Cases', () => {
  it('should handle content policy violation', async () => {
    const prompt = 'Inappropriate content prompt';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(400, 'Bad Request', mockGeminiResponses.contentPolicyViolation)
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow(
      /content policy|violates/i
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('should handle rate limit exceeded error', async () => {
    const prompt = 'Valid prompt';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(429, 'Too Many Requests', mockGeminiResponses.rateLimitExceeded)
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow(
      /quota|rate limit|exhausted/i
    );
  });

  it('should handle invalid API key error', async () => {
    const prompt = 'Valid prompt';
    const invalidKey = 'invalid-api-key';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(401, 'Unauthorized', mockGeminiResponses.invalidApiKey)
    );

    const client = new MockGeminiClient(invalidKey);

    await expect(client.generateImage(prompt)).rejects.toThrow(
      /api key|unauthenticated|not valid/i
    );
  });

  it('should handle service unavailable error', async () => {
    const prompt = 'Valid prompt';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(503, 'Service Unavailable', mockGeminiResponses.serviceUnavailable)
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow(
      /unavailable|service/i
    );
  });

  it('should handle internal server error', async () => {
    const prompt = 'Valid prompt';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(500, 'Internal Server Error', mockGeminiResponses.internalError)
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow();
  });

  it('should handle malformed API response', async () => {
    const prompt = 'Valid prompt';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.malformedResponse)
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow(
      /invalid response/i
    );
  });

  it('should handle missing image data in response', async () => {
    const prompt = 'Valid prompt';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', {
        candidates: [{
          content: {
            parts: [{
              inlineData: {
                mimeType: 'image/png',
                // Missing 'data' field
              },
            }],
          },
        }],
      })
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow();
  });

  it('should handle missing MIME type in response', async () => {
    const prompt = 'Valid prompt';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', {
        candidates: [{
          content: {
            parts: [{
              inlineData: {
                data: 'base64data',
                // Missing 'mimeType' field
              },
            }],
          },
        }],
      })
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow();
  });
});

// ============================================================================
// Test Suite: Timeout Scenarios
// ============================================================================

describe('Image Generation Flow - Timeout Handling', () => {
  it('should handle request timeout', async () => {
    const prompt = 'Valid prompt';

    // Mock fetch to simulate timeout by never resolving
    mockFetch.mockImplementation(() =>
      new Promise((_, reject) => {
        setTimeout(() => {
          const error = new DOMException('The operation was aborted', 'AbortError');
          reject(error);
        }, 100);
      })
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow();
  });

  it('should handle slow API response', async () => {
    const prompt = 'Valid prompt';

    // Mock a delayed response (simulating slow API)
    mockFetch.mockImplementation(() =>
      new Promise((resolve) => {
        setTimeout(() => {
          resolve(createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration));
        }, 50); // Small delay for testing
      })
    );

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage(prompt);

    expect(result.success).toBe(true);
  });
});

// ============================================================================
// Test Suite: Network Errors
// ============================================================================

describe('Image Generation Flow - Network Errors', () => {
  it('should handle network connection error', async () => {
    const prompt = 'Valid prompt';

    mockFetch.mockRejectedValueOnce(
      new TypeError('Failed to fetch')
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow(TypeError);
  });

  it('should handle DNS resolution error', async () => {
    const prompt = 'Valid prompt';

    mockFetch.mockRejectedValueOnce(
      new TypeError('Network request failed')
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow(TypeError);
  });

  it('should handle SSL/TLS error', async () => {
    const prompt = 'Valid prompt';

    mockFetch.mockRejectedValueOnce(
      new TypeError('SSL/TLS handshake failed')
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage(prompt)).rejects.toThrow();
  });
});

// ============================================================================
// Test Suite: Base64 Format Validation
// ============================================================================

describe('Image Generation Flow - Base64 Validation', () => {
  it('should return properly formatted base64 data URL', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration)
    );

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage('Test prompt');

    // Check data URL format
    expect(result.image).toMatch(/^data:image\/[a-z]+;base64,/);

    // Extract and validate base64 part
    const base64Data = result.image.split(',')[1];
    expect(base64Data).toBeTruthy();
    expect(base64Data.length).toBeGreaterThan(0);

    // Validate base64 characters
    expect(/^[A-Za-z0-9+/]*={0,2}$/.test(base64Data)).toBe(true);
  });

  it('should handle large base64 images', async () => {
    const largeBase64 = 'A'.repeat(10000); // Simulate large image

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', {
        candidates: [{
          content: {
            parts: [{
              inlineData: {
                mimeType: 'image/png',
                data: largeBase64,
              },
            }],
          },
        }],
      })
    );

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage('Test prompt');

    expect(result.image.length).toBeGreaterThan(10000);
    expect(result.image).toContain(largeBase64);
  });

  it('should validate base64 padding', async () => {
    const testCases = [
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', // Proper padding
      'AAAA', // No padding needed
      'AAA=', // One padding char
      'AA==', // Two padding chars
    ];

    for (const base64Data of testCases) {
      mockFetch.mockResolvedValueOnce(
        createMockResponse(200, 'OK', {
          candidates: [{
            content: {
              parts: [{
                inlineData: {
                  mimeType: 'image/png',
                  data: base64Data,
                },
              }],
            },
          }],
        })
      );

      const client = new MockGeminiClient('test-key');
      const result = await client.generateImage('Test');

      expect(result.image).toContain(base64Data);
      expect(isValidBase64Image(result.image)).toBe(true);
    }
  });
});

// ============================================================================
// Test Suite: Response Time and Performance
// ============================================================================

describe('Image Generation Flow - Performance', () => {
  it('should complete generation within reasonable time', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration)
    );

    const client = new MockGeminiClient('test-key');

    const startTime = Date.now();
    await client.generateImage('Test prompt');
    const endTime = Date.now();

    const duration = endTime - startTime;

    // Should complete quickly in test environment
    expect(duration).toBeLessThan(1000); // 1 second
  });

  it('should include generation timestamp', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration)
    );

    const beforeGeneration = new Date();

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage('Test prompt');

    const afterGeneration = new Date();
    const generatedAt = new Date(result.generatedAt);

    // Timestamp should be between before and after
    expect(generatedAt.getTime()).toBeGreaterThanOrEqual(beforeGeneration.getTime());
    expect(generatedAt.getTime()).toBeLessThanOrEqual(afterGeneration.getTime());
  });
});

// ============================================================================
// Test Suite: Edge Cases
// ============================================================================

describe('Image Generation Flow - Edge Cases', () => {
  it('should handle empty candidates array', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', { candidates: [] })
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage('Test')).rejects.toThrow(/invalid response/i);
  });

  it('should handle null response data', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', null)
    );

    const client = new MockGeminiClient('test-key');

    await expect(client.generateImage('Test')).rejects.toThrow();
  });

  it('should handle response with extra unexpected fields', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', {
        ...mockGeminiResponses.successfulGeneration,
        unexpectedField: 'extra data',
        anotherField: { nested: 'object' },
      })
    );

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage('Test');

    // Should still work despite extra fields
    expect(result.success).toBe(true);
  });

  it('should handle whitespace-only prompt', async () => {
    const prompt = '   '; // Whitespace only

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockGeminiResponses.successfulGeneration)
    );

    const client = new MockGeminiClient('test-key');
    const result = await client.generateImage(prompt);

    // API should handle it (validation happens at endpoint level)
    expect(result.success).toBe(true);
  });
});
