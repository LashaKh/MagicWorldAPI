/**
 * Unit Tests for AI Music API Client
 *
 * Tests for:
 * - Music generation request creation
 * - Job status polling
 * - Model selection (Suno, Producer, Nuro)
 * - Bearer token authentication
 * - API error handling (400, 401, 429, 500, 503)
 * - Retry logic with exponential backoff
 * - Timeout handling
 * - Job ID tracking
 *
 * @module tests/unit/ai-music-client.test
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import type { MusicGenerationRequest, JobCreatedResponse, JobStatusResponse, MusicResult } from '@shared/types';
import { BaseClient, ApiError } from '@shared/clients/base-client';

// ============================================================================
// Mock AI Music API Client (to be implemented)
// ============================================================================

/**
 * AI Music API Client Configuration
 */
interface AIMusicClientConfig {
  apiKey: string;
  timeoutMs?: number;
  retryConfig?: {
    maxRetries?: number;
    initialDelayMs?: number;
    maxDelayMs?: number;
    backoffMultiplier?: number;
  };
}

/**
 * Mock AI Music API Client
 * This is a placeholder for the actual implementation (T042)
 */
class AIMusicClient extends BaseClient {
  private model: string = 'suno';

  constructor(apiKey: string, config?: Partial<AIMusicClientConfig>) {
    super({
      baseUrl: 'https://api.aimusic.example.com',
      apiKey,
      authMethod: 'bearer',
      timeoutMs: config?.timeoutMs ?? 30000,
      retryConfig: config?.retryConfig,
    });
  }

  /**
   * Set the model to use for music generation
   */
  setModel(model: 'suno' | 'producer' | 'nuro'): void {
    this.model = model;
  }

  /**
   * Get the current model
   */
  getModel(): string {
    return this.model;
  }

  /**
   * Create a music generation job
   */
  async createMusicJob(request: MusicGenerationRequest): Promise<JobCreatedResponse> {
    const response = await this.request<{
      jobId: string;
      statusUrl: string;
      estimatedTime: string;
    }>('/v1/music/generate', {
      method: 'POST',
      body: {
        ...request,
        model: request.model ?? this.model,
      },
    });

    return {
      success: true,
      jobId: response.data.jobId,
      statusUrl: response.data.statusUrl,
      estimatedTime: response.data.estimatedTime,
    };
  }

  /**
   * Get the status of a music generation job
   */
  async getJobStatus(jobId: string): Promise<JobStatusResponse> {
    const response = await this.request<JobStatusResponse>(`/v1/music/jobs/${jobId}`, {
      method: 'GET',
    });

    return response.data;
  }

  /**
   * Poll for job completion with timeout
   */
  async pollJobCompletion(
    jobId: string,
    pollIntervalMs: number = 5000,
    maxWaitMs: number = 300000
  ): Promise<JobStatusResponse> {
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitMs) {
      const status = await this.getJobStatus(jobId);

      if (status.status === 'completed' || status.status === 'failed') {
        return status;
      }

      await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
    }

    throw new Error(`Job ${jobId} did not complete within ${maxWaitMs}ms`);
  }
}

// ============================================================================
// Mock fetch - MUST be before imports
// ============================================================================

const mockFetch = vi.fn();
global.fetch = mockFetch;

// ============================================================================
// Test Helpers
// ============================================================================

/**
 * Create a mock successful job creation response
 */
function createMockJobCreatedResponse(
  jobId: string = '550e8400-e29b-41d4-a716-446655440000',
  estimatedTime: string = '2-3 minutes'
): Response {
  const data = {
    jobId,
    statusUrl: `/v1/music/jobs/${jobId}`,
    estimatedTime,
  };

  return new Response(JSON.stringify(data), {
    status: 200,
    statusText: 'OK',
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

/**
 * Create a mock job status response
 */
function createMockJobStatusResponse(
  status: 'pending' | 'processing' | 'completed' | 'failed',
  progress: number,
  jobId: string = '550e8400-e29b-41d4-a716-446655440000',
  result?: MusicResult
): Response {
  const data: JobStatusResponse = {
    jobId,
    status,
    progress,
    message: `Job is ${status}`,
    result,
  };

  return new Response(JSON.stringify(data), {
    status: 200,
    statusText: 'OK',
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

/**
 * Create a mock completed music result
 */
function createMockMusicResult(): MusicResult {
  return {
    type: 'music',
    url: 'https://cdn.aimusic.example.com/music/550e8400.mp3',
    duration: 180,
    format: 'mp3',
    sizeBytes: 4500000,
  };
}

/**
 * Create a mock HTTP error response
 */
function createMockErrorResponse(
  statusCode: number,
  message: string = 'API Error'
): Response {
  const data = {
    error: {
      code: 'API_ERROR',
      message,
    },
  };

  return new Response(JSON.stringify(data), {
    status: statusCode,
    statusText: `HTTP ${statusCode}`,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

// ============================================================================
// Test Suite
// ============================================================================

describe('AIMusicClient', () => {
  let client: AIMusicClient;
  const TEST_API_KEY = 'test-bearer-token-12345';

  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();

    // Create a new client instance
    client = new AIMusicClient(TEST_API_KEY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ============================================================================
  // Constructor Tests
  // ============================================================================

  describe('Constructor', () => {
    it('should create a client with API key', () => {
      const newClient = new AIMusicClient('my-api-key');
      expect(newClient).toBeInstanceOf(AIMusicClient);
      expect(newClient.getModel()).toBe('suno');
    });

    it('should use default model (suno)', () => {
      const newClient = new AIMusicClient('test-key');
      expect(newClient.getModel()).toBe('suno');
    });

    it('should accept custom timeout configuration', () => {
      const newClient = new AIMusicClient('test-key', {
        timeoutMs: 60000,
      });
      expect(newClient).toBeInstanceOf(AIMusicClient);
    });

    it('should accept custom retry configuration', () => {
      const newClient = new AIMusicClient('test-key', {
        retryConfig: {
          maxRetries: 5,
          initialDelayMs: 500,
          maxDelayMs: 10000,
          backoffMultiplier: 3,
        },
      });
      expect(newClient).toBeInstanceOf(AIMusicClient);
    });
  });

  // ============================================================================
  // Model Selection Tests
  // ============================================================================

  describe('Model Selection', () => {
    it('should use default model suno', () => {
      expect(client.getModel()).toBe('suno');
    });

    it('should allow changing to producer model', () => {
      client.setModel('producer');
      expect(client.getModel()).toBe('producer');
    });

    it('should allow changing to nuro model', () => {
      client.setModel('nuro');
      expect(client.getModel()).toBe('nuro');
    });

    it('should persist model changes', () => {
      client.setModel('producer');
      expect(client.getModel()).toBe('producer');

      client.setModel('nuro');
      expect(client.getModel()).toBe('nuro');

      client.setModel('suno');
      expect(client.getModel()).toBe('suno');
    });
  });

  // ============================================================================
  // Bearer Token Authentication Tests
  // ============================================================================

  describe('Bearer Token Authentication', () => {
    it('should include Bearer token in Authorization header', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      await client.createMusicJob({
        prompt: 'Epic orchestral music',
        duration: 60,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Bearer ${TEST_API_KEY}`,
          }),
        })
      );
    });

    it('should authenticate all requests with Bearer token', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';

      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse(jobId));
      await client.createMusicJob({ prompt: 'Test' });

      mockFetch.mockResolvedValueOnce(
        createMockJobStatusResponse('processing', 50, jobId)
      );
      await client.getJobStatus(jobId);

      // Both requests should have Bearer token
      expect(mockFetch).toHaveBeenCalledTimes(2);
      mockFetch.mock.calls.forEach((call) => {
        expect(call[1]?.headers).toMatchObject({
          Authorization: `Bearer ${TEST_API_KEY}`,
        });
      });
    });
  });

  // ============================================================================
  // Music Generation Request Creation Tests
  // ============================================================================

  describe('createMusicJob - Request Creation', () => {
    it('should create job with minimal prompt', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      const request: MusicGenerationRequest = {
        prompt: 'Epic orchestral music',
      };

      const result = await client.createMusicJob(request);

      expect(result.success).toBe(true);
      expect(result.jobId).toBeDefined();
      expect(result.statusUrl).toContain('/v1/music/jobs/');
      expect(result.estimatedTime).toBeDefined();
    });

    it('should create job with all parameters', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      const request: MusicGenerationRequest = {
        prompt: 'Energetic rock music',
        mood: 'energetic',
        style: 'rock',
        duration: 120,
        lyrics: 'Test lyrics here',
        model: 'producer',
        instrumental: false,
      };

      const result = await client.createMusicJob(request);

      expect(result.success).toBe(true);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/v1/music/generate'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"prompt":"Energetic rock music"'),
        })
      );
    });

    it('should use model from request if specified', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      const request: MusicGenerationRequest = {
        prompt: 'Calm ambient music',
        model: 'nuro',
      };

      await client.createMusicJob(request);

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.model).toBe('nuro');
    });

    it('should use default model if not specified in request', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      client.setModel('producer');

      const request: MusicGenerationRequest = {
        prompt: 'Electronic music',
      };

      await client.createMusicJob(request);

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.model).toBe('producer');
    });

    it('should create job with instrumental flag', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      const request: MusicGenerationRequest = {
        prompt: 'Instrumental jazz',
        instrumental: true,
      };

      await client.createMusicJob(request);

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.instrumental).toBe(true);
    });

    it('should include mood and style in request', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      const request: MusicGenerationRequest = {
        mood: 'calm',
        style: 'ambient',
        duration: 180,
      };

      await client.createMusicJob(request);

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.mood).toBe('calm');
      expect(requestBody.style).toBe('ambient');
      expect(requestBody.duration).toBe(180);
    });

    it('should return valid job ID in UUID v4 format', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse(jobId));

      const result = await client.createMusicJob({ prompt: 'Test' });

      // Validate UUID v4 format
      expect(result.jobId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
    });
  });

  // ============================================================================
  // Job Status Polling Tests
  // ============================================================================

  describe('getJobStatus - Status Polling', () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440000';

    it('should retrieve pending job status', async () => {
      mockFetch.mockResolvedValueOnce(
        createMockJobStatusResponse('pending', 0, jobId)
      );

      const status = await client.getJobStatus(jobId);

      expect(status.jobId).toBe(jobId);
      expect(status.status).toBe('pending');
      expect(status.progress).toBe(0);
    });

    it('should retrieve processing job status with progress', async () => {
      mockFetch.mockResolvedValueOnce(
        createMockJobStatusResponse('processing', 45, jobId)
      );

      const status = await client.getJobStatus(jobId);

      expect(status.jobId).toBe(jobId);
      expect(status.status).toBe('processing');
      expect(status.progress).toBe(45);
    });

    it('should retrieve completed job status with result', async () => {
      const musicResult = createMockMusicResult();

      mockFetch.mockResolvedValueOnce(
        createMockJobStatusResponse('completed', 100, jobId, musicResult)
      );

      const status = await client.getJobStatus(jobId);

      expect(status.jobId).toBe(jobId);
      expect(status.status).toBe('completed');
      expect(status.progress).toBe(100);
      expect(status.result).toBeDefined();
      expect(status.result?.type).toBe('music');
    });

    it('should include music URL in completed result', async () => {
      const musicResult = createMockMusicResult();

      mockFetch.mockResolvedValueOnce(
        createMockJobStatusResponse('completed', 100, jobId, musicResult)
      );

      const status = await client.getJobStatus(jobId);

      expect(status.result).toBeDefined();
      if (status.result?.type === 'music') {
        expect(status.result.url).toContain('https://');
        expect(status.result.url).toContain('.mp3');
        expect(status.result.duration).toBe(180);
        expect(status.result.format).toBe('mp3');
      }
    });

    it('should handle failed job status', async () => {
      const errorResponse = new Response(
        JSON.stringify({
          jobId,
          status: 'failed',
          progress: 0,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Music generation failed',
            timestamp: new Date().toISOString(),
            retryable: true,
          },
        }),
        {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        }
      );

      mockFetch.mockResolvedValueOnce(errorResponse);

      const status = await client.getJobStatus(jobId);

      expect(status.status).toBe('failed');
      expect(status.error).toBeDefined();
      expect(status.error?.code).toBe('INTERNAL_ERROR');
    });
  });

  // ============================================================================
  // Job ID Tracking Tests
  // ============================================================================

  describe('Job ID Tracking', () => {
    it('should track job ID throughout lifecycle', async () => {
      const jobId = '123e4567-e89b-42d3-a456-426614174000';

      // Create job
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse(jobId));
      const created = await client.createMusicJob({ prompt: 'Test' });
      expect(created.jobId).toBe(jobId);

      // Check status
      mockFetch.mockResolvedValueOnce(
        createMockJobStatusResponse('processing', 50, jobId)
      );
      const status = await client.getJobStatus(jobId);
      expect(status.jobId).toBe(jobId);
    });

    it('should handle multiple concurrent jobs', async () => {
      const jobId1 = '550e8400-e29b-41d4-a716-446655440001';
      const jobId2 = '550e8400-e29b-41d4-a716-446655440002';

      mockFetch
        .mockResolvedValueOnce(createMockJobCreatedResponse(jobId1))
        .mockResolvedValueOnce(createMockJobCreatedResponse(jobId2));

      const job1 = await client.createMusicJob({ prompt: 'Job 1' });
      const job2 = await client.createMusicJob({ prompt: 'Job 2' });

      expect(job1.jobId).toBe(jobId1);
      expect(job2.jobId).toBe(jobId2);
      expect(job1.jobId).not.toBe(job2.jobId);
    });
  });

  // ============================================================================
  // API Error Handling Tests
  // ============================================================================

  describe('API Error Handling', () => {
    it('should handle 400 Bad Request error', async () => {
      mockFetch.mockResolvedValueOnce(
        createMockErrorResponse(400, 'Invalid music generation parameters')
      );

      try {
        await client.createMusicJob({ prompt: '' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(400);
        expect(apiError.details.errorCode).toBe('INVALID_PARAMETERS');
        expect(apiError.details.retryable).toBe(false);
      }
    });

    it('should handle 401 Unauthorized error', async () => {
      mockFetch.mockResolvedValueOnce(
        createMockErrorResponse(401, 'Invalid Bearer token')
      );

      try {
        await client.createMusicJob({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(401);
        expect(apiError.details.errorCode).toBe('UNAUTHORIZED');
        expect(apiError.details.retryable).toBe(false);
        expect(apiError.details.message).toContain('Invalid Bearer token');
      }
    });

    it('should handle 429 Rate Limit error', async () => {
      // Mock multiple responses for retries
      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(429, 'Rate limit exceeded'))
      );

      try {
        await client.createMusicJob({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(429);
        expect(apiError.details.errorCode).toBe('RATE_LIMIT_EXCEEDED');
        expect(apiError.details.retryable).toBe(true);
      }
    });

    it('should handle 500 Internal Server Error', async () => {
      // Mock multiple responses for retries
      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(500, 'Internal server error'))
      );

      try {
        await client.createMusicJob({ prompt: 'Test' });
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
      // Mock multiple responses for retries
      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(503, 'Service temporarily unavailable'))
      );

      try {
        await client.createMusicJob({ prompt: 'Test' });
        expect.fail('Should have thrown an error');
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const apiError = e as ApiError;
        expect(apiError.details.statusCode).toBe(503);
        expect(apiError.details.errorCode).toBe('SERVICE_UNAVAILABLE');
        expect(apiError.details.retryable).toBe(true);
      }
    });

    it('should mark server errors (5xx) as retryable', async () => {
      const serverErrorCodes = [500, 502, 503, 504];

      for (const statusCode of serverErrorCodes) {
        mockFetch.mockImplementation(() =>
          Promise.resolve(createMockErrorResponse(statusCode))
        );

        try {
          await client.createMusicJob({ prompt: 'Test' });
          expect.fail(`Should have thrown an error for status ${statusCode}`);
        } catch (e) {
          expect(e).toBeInstanceOf(ApiError);
          const apiError = e as ApiError;
          expect(apiError.details.retryable).toBe(true);
        }

        mockFetch.mockReset();
      }
    });

    it('should mark client errors (4xx) as non-retryable', async () => {
      const clientErrorCodes = [400, 401, 403, 404];

      for (const statusCode of clientErrorCodes) {
        mockFetch.mockResolvedValueOnce(createMockErrorResponse(statusCode));

        try {
          await client.createMusicJob({ prompt: 'Test' });
        } catch (e) {
          const apiError = e as ApiError;
          expect(apiError.details.retryable).toBe(false);
        }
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
      mockFetch.mockResolvedValue(createMockErrorResponse(400, 'Bad request'));

      await expect(client.createMusicJob({ prompt: 'Test' })).rejects.toThrow();

      // Should only be called once (no retries for client errors)
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should NOT retry on 401 unauthorized errors', async () => {
      mockFetch.mockResolvedValue(createMockErrorResponse(401, 'Unauthorized'));

      await expect(client.createMusicJob({ prompt: 'Test' })).rejects.toThrow();

      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should retry on 500 server errors', async () => {
      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(500, 'Internal error'))
      );

      const promise = client.createMusicJob({ prompt: 'Test' });

      // Fast-forward through retry delays
      await vi.runAllTimersAsync();

      await expect(promise).rejects.toThrow();

      // Should retry 3 times (1 initial + 3 retries)
      expect(mockFetch).toHaveBeenCalledTimes(4);
    });

    it('should retry on 503 service unavailable errors', async () => {
      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(503, 'Service unavailable'))
      );

      const promise = client.createMusicJob({ prompt: 'Test' });
      await vi.runAllTimersAsync();

      await expect(promise).rejects.toThrow();
      expect(mockFetch).toHaveBeenCalledTimes(4); // 1 + 3 retries
    });

    it('should succeed after retries if error resolves', async () => {
      mockFetch
        .mockResolvedValueOnce(createMockErrorResponse(503, 'Temporary error'))
        .mockResolvedValueOnce(createMockErrorResponse(503, 'Temporary error'))
        .mockResolvedValueOnce(createMockJobCreatedResponse());

      const promise = client.createMusicJob({ prompt: 'Test' });
      await vi.runAllTimersAsync();

      const result = await promise;

      expect(result.success).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('should apply exponential backoff between retries', async () => {
      const client = new AIMusicClient(TEST_API_KEY, {
        retryConfig: {
          maxRetries: 3,
          initialDelayMs: 1000,
          maxDelayMs: 30000,
          backoffMultiplier: 2,
        },
      });

      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(503, 'Service unavailable'))
      );

      const promise = client.createMusicJob({ prompt: 'Test' });

      // Manually advance timers and verify delays
      await vi.advanceTimersByTimeAsync(500);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1000);
      expect(mockFetch).toHaveBeenCalledTimes(2);

      await vi.advanceTimersByTimeAsync(2500);
      expect(mockFetch).toHaveBeenCalledTimes(3);

      await vi.advanceTimersByTimeAsync(5000);
      expect(mockFetch).toHaveBeenCalledTimes(4);

      await expect(promise).rejects.toThrow();
    });

    it('should respect maxRetries configuration', async () => {
      const client = new AIMusicClient(TEST_API_KEY, {
        retryConfig: {
          maxRetries: 2,
          initialDelayMs: 100,
        },
      });

      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(500, 'Server error'))
      );

      const promise = client.createMusicJob({ prompt: 'Test' });
      await vi.runAllTimersAsync();

      await expect(promise).rejects.toThrow();

      // Should be called 3 times (1 initial + 2 retries)
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });
  });

  // ============================================================================
  // Timeout Handling Tests
  // ============================================================================

  describe('Timeout Handling', () => {
    it('should handle timeout during job creation', async () => {
      const client = new AIMusicClient(TEST_API_KEY, {
        timeoutMs: 100,
      });

      // Mock a fetch that never resolves
      mockFetch.mockImplementation(
        () => new Promise(() => {}) // Never resolves
      );

      await expect(client.createMusicJob({ prompt: 'Test' })).rejects.toThrow();
    }, 15000); // Increase test timeout

    it('should complete request within timeout', async () => {
      const client = new AIMusicClient(TEST_API_KEY, {
        timeoutMs: 10000,
      });

      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      const result = await client.createMusicJob({ prompt: 'Test' });
      expect(result.success).toBe(true);
    });
  });

  // ============================================================================
  // Edge Cases and Special Scenarios
  // ============================================================================

  describe('Edge Cases', () => {
    it('should handle empty prompt gracefully', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      const result = await client.createMusicJob({ prompt: '' });

      expect(result.success).toBe(true);
    });

    it('should handle requests with only mood and style', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      const result = await client.createMusicJob({
        mood: 'epic',
        style: 'orchestral',
      });

      expect(result.success).toBe(true);
    });

    it('should handle very long lyrics', async () => {
      mockFetch.mockResolvedValueOnce(createMockJobCreatedResponse());

      const longLyrics = 'A'.repeat(5000);
      const result = await client.createMusicJob({
        prompt: 'Test',
        lyrics: longLyrics,
      });

      expect(result.success).toBe(true);
    });

    it('should handle concurrent job creation requests', async () => {
      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockJobCreatedResponse())
      );

      const promises = [
        client.createMusicJob({ prompt: 'Song 1' }),
        client.createMusicJob({ prompt: 'Song 2' }),
        client.createMusicJob({ prompt: 'Song 3' }),
      ];

      const results = await Promise.all(promises);

      expect(results).toHaveLength(3);
      results.forEach((result) => {
        expect(result.success).toBe(true);
      });
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('should maintain separate state for multiple client instances', async () => {
      const client1 = new AIMusicClient('key1');
      const client2 = new AIMusicClient('key2');

      client1.setModel('producer');
      client2.setModel('nuro');

      expect(client1.getModel()).toBe('producer');
      expect(client2.getModel()).toBe('nuro');
    });
  });

  // ============================================================================
  // Poll Job Completion Tests
  // ============================================================================

  describe('pollJobCompletion', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should poll until job completes', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';
      const musicResult = createMockMusicResult();

      mockFetch
        .mockResolvedValueOnce(createMockJobStatusResponse('processing', 25, jobId))
        .mockResolvedValueOnce(createMockJobStatusResponse('processing', 50, jobId))
        .mockResolvedValueOnce(createMockJobStatusResponse('processing', 75, jobId))
        .mockResolvedValueOnce(createMockJobStatusResponse('completed', 100, jobId, musicResult));

      const promise = client.pollJobCompletion(jobId, 5000, 60000);

      // Advance through polling intervals
      await vi.advanceTimersByTimeAsync(5000); // First poll
      await vi.advanceTimersByTimeAsync(5000); // Second poll
      await vi.advanceTimersByTimeAsync(5000); // Third poll
      await vi.advanceTimersByTimeAsync(5000); // Final poll

      const result = await promise;

      expect(result.status).toBe('completed');
      expect(result.result).toBeDefined();
      expect(mockFetch).toHaveBeenCalledTimes(4);
    });

    it('should return immediately if job already completed', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';
      const musicResult = createMockMusicResult();

      mockFetch.mockResolvedValueOnce(
        createMockJobStatusResponse('completed', 100, jobId, musicResult)
      );

      const result = await client.pollJobCompletion(jobId);

      expect(result.status).toBe('completed');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should throw error if job does not complete within timeout', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';

      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockJobStatusResponse('processing', 50, jobId))
      );

      const promise = client.pollJobCompletion(jobId, 1000, 5000);

      await vi.advanceTimersByTimeAsync(6000);

      await expect(promise).rejects.toThrow('did not complete within 5000ms');
    });
  });
});
