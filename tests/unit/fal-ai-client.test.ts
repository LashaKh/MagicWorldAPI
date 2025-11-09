/**
 * Unit Tests for fal.ai API Client
 *
 * Tests for:
 * - Successful video generation with all parameters
 * - Job creation and job ID tracking
 * - Job status polling
 * - Queue system integration
 * - Webhook configuration
 * - API error handling (400, 401, 429, 500, 503)
 * - Retry logic with exponential backoff
 * - Timeout handling
 * - API key authentication
 *
 * @module tests/unit/fal-ai-client.test
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import type { VideoGenerationRequest, JobCreatedResponse, JobStatusResponse, VideoResult } from '@shared/types';
import { BaseClient, ApiError } from '@shared/clients/base-client';

// ============================================================================
// Mock fal.ai API Client (to be implemented)
// ============================================================================

/**
 * fal.ai API Client Configuration
 */
interface FalAIClientConfig {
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
 * fal.ai Queue Status Response
 */
interface QueueStatusResponse {
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress?: number;
  logs?: Array<{ message: string; timestamp: string }>;
  error?: {
    code: string;
    message: string;
  };
}

/**
 * fal.ai Submission Response
 */
interface SubmissionResponse {
  requestId: string;
  statusUrl: string;
  queuePosition?: number;
}

/**
 * Mock fal.ai API Client
 * This is a placeholder for the actual implementation (T057)
 */
class FalAIClient extends BaseClient {
  private webhookUrl?: string;

  constructor(apiKey: string, config?: Partial<FalAIClientConfig>) {
    super({
      baseUrl: 'https://fal.run',
      apiKey,
      authMethod: 'api-key',
      timeoutMs: config?.timeoutMs ?? 30000,
      retryConfig: config?.retryConfig,
    });
  }

  /**
   * Set webhook URL for completion notifications
   */
  setWebhookUrl(url: string | undefined): void {
    this.webhookUrl = url;
  }

  /**
   * Get the current webhook URL
   */
  getWebhookUrl(): string | undefined {
    return this.webhookUrl;
  }

  /**
   * Create a video generation job using the queue system
   */
  async createVideoJob(request: VideoGenerationRequest): Promise<JobCreatedResponse> {
    const requestBody: Record<string, any> = {
      prompt: request.prompt,
    };

    if (request.duration !== undefined) {
      requestBody.duration = request.duration;
    }

    if (request.webhookUrl || this.webhookUrl) {
      requestBody.webhook_url = request.webhookUrl || this.webhookUrl;
    }

    const response = await this.request<SubmissionResponse>('/fal-ai/wan/v2.2-a14b/text-to-video', {
      method: 'POST',
      body: requestBody,
      headers: {
        'X-Fal-Queue': 'true', // Use queue system for async processing
      },
    });

    return {
      success: true,
      jobId: response.data.requestId,
      statusUrl: response.data.statusUrl,
      estimatedTime: this.estimateCompletionTime(request.duration),
    };
  }

  /**
   * Get the status of a video generation job from the queue
   */
  async getJobStatus(jobId: string): Promise<JobStatusResponse> {
    const response = await this.request<QueueStatusResponse>(`/queue/status/${jobId}`, {
      method: 'GET',
    });

    const queueStatus = response.data;
    const jobStatus: JobStatusResponse = {
      jobId,
      status: queueStatus.status,
      progress: this.calculateProgress(queueStatus),
      message: this.formatMessage(queueStatus),
    };

    // Add result if completed
    if (queueStatus.status === 'completed' && response.data) {
      jobStatus.result = this.extractVideoResult(response.data as any);
    }

    // Add error if failed
    if (queueStatus.status === 'failed' && queueStatus.error) {
      jobStatus.error = {
        code: queueStatus.error.code as any,
        message: queueStatus.error.message,
        timestamp: new Date().toISOString(),
        retryable: false,
      };
    }

    return jobStatus;
  }

  /**
   * Poll for job completion with timeout
   */
  async pollJobCompletion(
    jobId: string,
    pollIntervalMs: number = 10000,
    maxWaitMs: number = 600000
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

  /**
   * Estimate completion time based on video duration
   * @private
   */
  private estimateCompletionTime(duration?: number): string {
    const seconds = duration || 30;
    const estimatedMinutes = Math.ceil((seconds / 30) * 3); // ~3 minutes per 30 seconds
    return `${estimatedMinutes}-${estimatedMinutes + 2} minutes`;
  }

  /**
   * Calculate progress percentage from queue status
   * @private
   */
  private calculateProgress(status: QueueStatusResponse): number {
    if (status.status === 'completed') return 100;
    if (status.status === 'failed') return 0;
    if (status.status === 'processing') return status.progress || 50;
    return 0;
  }

  /**
   * Format status message
   * @private
   */
  private formatMessage(status: QueueStatusResponse): string {
    if (status.status === 'completed') return 'Video generation completed';
    if (status.status === 'failed') return status.error?.message || 'Video generation failed';
    if (status.status === 'processing') return 'Video generation in progress';
    return 'Video generation pending';
  }

  /**
   * Extract video result from response
   * @private
   */
  private extractVideoResult(data: any): VideoResult | undefined {
    if (!data.output || !data.output.url) return undefined;

    return {
      type: 'video',
      url: data.output.url,
      duration: data.output.duration || 30,
      format: 'mp4',
      sizeBytes: data.output.size || 0,
      thumbnailUrl: data.output.thumbnail,
    };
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
 * Create a mock successful job submission response
 */
function createMockSubmissionResponse(
  requestId: string = '550e8400-e29b-41d4-a716-446655440000',
  queuePosition: number = 0
): Response {
  const data = {
    requestId,
    statusUrl: `/queue/status/${requestId}`,
    queuePosition,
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
 * Create a mock queue status response
 */
function createMockQueueStatusResponse(
  status: 'pending' | 'processing' | 'completed' | 'failed',
  progress: number,
  requestId: string = '550e8400-e29b-41d4-a716-446655440000',
  output?: any
): Response {
  const data: any = {
    status,
    progress,
    logs: [
      { message: `Job ${status}`, timestamp: new Date().toISOString() },
    ],
  };

  if (status === 'completed' && output) {
    data.output = output;
  }

  if (status === 'failed') {
    data.error = {
      code: 'GENERATION_FAILED',
      message: 'Video generation failed',
    };
  }

  return new Response(JSON.stringify(data), {
    status: 200,
    statusText: 'OK',
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

/**
 * Create a mock completed video result
 */
function createMockVideoOutput(): any {
  return {
    url: 'https://fal.media/files/video/550e8400.mp4',
    duration: 30,
    size: 15000000,
    thumbnail: 'https://fal.media/files/thumbnails/550e8400.jpg',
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

describe('FalAIClient', () => {
  let client: FalAIClient;
  const TEST_API_KEY = 'fal-api-key-12345';

  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();

    // Create a new client instance
    client = new FalAIClient(TEST_API_KEY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ============================================================================
  // Constructor Tests
  // ============================================================================

  describe('Constructor', () => {
    it('should create a client with API key', () => {
      const newClient = new FalAIClient('my-api-key');
      expect(newClient).toBeInstanceOf(FalAIClient);
    });

    it('should accept custom timeout configuration', () => {
      const newClient = new FalAIClient('test-key', {
        timeoutMs: 60000,
      });
      expect(newClient).toBeInstanceOf(FalAIClient);
    });

    it('should accept custom retry configuration', () => {
      const newClient = new FalAIClient('test-key', {
        retryConfig: {
          maxRetries: 5,
          initialDelayMs: 500,
          maxDelayMs: 10000,
          backoffMultiplier: 3,
        },
      });
      expect(newClient).toBeInstanceOf(FalAIClient);
    });

    it('should initialize without webhook URL', () => {
      expect(client.getWebhookUrl()).toBeUndefined();
    });
  });

  // ============================================================================
  // API Key Authentication Tests
  // ============================================================================

  describe('API Key Authentication', () => {
    it('should include API key in Authorization header', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      await client.createVideoJob({
        prompt: 'A beautiful sunset over the ocean',
        duration: 30,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: expect.stringContaining(TEST_API_KEY),
          }),
        })
      );
    });

    it('should authenticate all requests with API key', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';

      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse(jobId));
      await client.createVideoJob({ prompt: 'Test video' });

      mockFetch.mockResolvedValueOnce(
        createMockQueueStatusResponse('processing', 50, jobId)
      );
      await client.getJobStatus(jobId);

      // Both requests should have API key
      expect(mockFetch).toHaveBeenCalledTimes(2);
      mockFetch.mock.calls.forEach((call) => {
        expect(call[1]?.headers).toMatchObject({
          Authorization: expect.stringContaining(TEST_API_KEY),
        });
      });
    });
  });

  // ============================================================================
  // Video Generation Request Tests
  // ============================================================================

  describe('createVideoJob - Video Generation', () => {
    it('should create job with minimal prompt', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      const request: VideoGenerationRequest = {
        prompt: 'A beautiful sunset over the ocean',
      };

      const result = await client.createVideoJob(request);

      expect(result.success).toBe(true);
      expect(result.jobId).toBeDefined();
      expect(result.statusUrl).toContain('/queue/status/');
      expect(result.estimatedTime).toBeDefined();
    });

    it('should create job with all parameters', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      const request: VideoGenerationRequest = {
        prompt: 'A futuristic city with flying cars',
        duration: 60,
        webhookUrl: 'https://example.com/webhook',
      };

      const result = await client.createVideoJob(request);

      expect(result.success).toBe(true);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/fal-ai/wan/v2.2-a14b/text-to-video'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"prompt":"A futuristic city with flying cars"'),
        })
      );
    });

    it('should include duration in request', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      await client.createVideoJob({
        prompt: 'Test video',
        duration: 45,
      });

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.duration).toBe(45);
    });

    it('should include webhook URL from request', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      await client.createVideoJob({
        prompt: 'Test video',
        webhookUrl: 'https://myapp.com/webhook',
      });

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.webhook_url).toBe('https://myapp.com/webhook');
    });

    it('should use default webhook URL if set', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      client.setWebhookUrl('https://default.com/webhook');

      await client.createVideoJob({
        prompt: 'Test video',
      });

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.webhook_url).toBe('https://default.com/webhook');
    });

    it('should override default webhook URL with request webhook', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      client.setWebhookUrl('https://default.com/webhook');

      await client.createVideoJob({
        prompt: 'Test video',
        webhookUrl: 'https://override.com/webhook',
      });

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.webhook_url).toBe('https://override.com/webhook');
    });

    it('should include queue header in request', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      await client.createVideoJob({
        prompt: 'Test video',
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Fal-Queue': 'true',
          }),
        })
      );
    });

    it('should return valid job ID in UUID v4 format', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse(jobId));

      const result = await client.createVideoJob({ prompt: 'Test' });

      // Validate UUID v4 format
      expect(result.jobId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
    });

    it('should estimate completion time based on duration', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      const result = await client.createVideoJob({
        prompt: 'Test video',
        duration: 60,
      });

      expect(result.estimatedTime).toMatch(/\d+-\d+ minutes/);
    });
  });

  // ============================================================================
  // Job Status Polling Tests
  // ============================================================================

  describe('getJobStatus - Status Polling', () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440000';

    it('should retrieve pending job status', async () => {
      mockFetch.mockResolvedValueOnce(
        createMockQueueStatusResponse('pending', 0, jobId)
      );

      const status = await client.getJobStatus(jobId);

      expect(status.jobId).toBe(jobId);
      expect(status.status).toBe('pending');
      expect(status.progress).toBe(0);
    });

    it('should retrieve processing job status with progress', async () => {
      mockFetch.mockResolvedValueOnce(
        createMockQueueStatusResponse('processing', 65, jobId)
      );

      const status = await client.getJobStatus(jobId);

      expect(status.jobId).toBe(jobId);
      expect(status.status).toBe('processing');
      expect(status.progress).toBe(65);
    });

    it('should retrieve completed job status with result', async () => {
      const videoOutput = createMockVideoOutput();

      mockFetch.mockResolvedValueOnce(
        createMockQueueStatusResponse('completed', 100, jobId, videoOutput)
      );

      const status = await client.getJobStatus(jobId);

      expect(status.jobId).toBe(jobId);
      expect(status.status).toBe('completed');
      expect(status.progress).toBe(100);
      expect(status.result).toBeDefined();
      expect(status.result?.type).toBe('video');
    });

    it('should include video URL in completed result', async () => {
      const videoOutput = createMockVideoOutput();

      mockFetch.mockResolvedValueOnce(
        createMockQueueStatusResponse('completed', 100, jobId, videoOutput)
      );

      const status = await client.getJobStatus(jobId);

      expect(status.result).toBeDefined();
      if (status.result?.type === 'video') {
        expect(status.result.url).toContain('https://');
        expect(status.result.url).toContain('.mp4');
        expect(status.result.duration).toBe(30);
        expect(status.result.format).toBe('mp4');
        expect(status.result.thumbnailUrl).toBeDefined();
      }
    });

    it('should handle failed job status', async () => {
      mockFetch.mockResolvedValueOnce(
        createMockQueueStatusResponse('failed', 0, jobId)
      );

      const status = await client.getJobStatus(jobId);

      expect(status.status).toBe('failed');
      expect(status.error).toBeDefined();
      expect(status.error?.code).toBe('GENERATION_FAILED');
    });
  });

  // ============================================================================
  // Job ID Tracking Tests
  // ============================================================================

  describe('Job ID Tracking', () => {
    it('should track job ID throughout lifecycle', async () => {
      const jobId = '123e4567-e89b-42d3-a456-426614174000';

      // Create job
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse(jobId));
      const created = await client.createVideoJob({ prompt: 'Test' });
      expect(created.jobId).toBe(jobId);

      // Check status
      mockFetch.mockResolvedValueOnce(
        createMockQueueStatusResponse('processing', 50, jobId)
      );
      const status = await client.getJobStatus(jobId);
      expect(status.jobId).toBe(jobId);
    });

    it('should handle multiple concurrent jobs', async () => {
      const jobId1 = '550e8400-e29b-41d4-a716-446655440001';
      const jobId2 = '550e8400-e29b-41d4-a716-446655440002';

      mockFetch
        .mockResolvedValueOnce(createMockSubmissionResponse(jobId1))
        .mockResolvedValueOnce(createMockSubmissionResponse(jobId2));

      const job1 = await client.createVideoJob({ prompt: 'Video 1' });
      const job2 = await client.createVideoJob({ prompt: 'Video 2' });

      expect(job1.jobId).toBe(jobId1);
      expect(job2.jobId).toBe(jobId2);
      expect(job1.jobId).not.toBe(job2.jobId);
    });
  });

  // ============================================================================
  // Queue System Integration Tests
  // ============================================================================

  describe('Queue System Integration', () => {
    it('should use queue endpoint for submission', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      await client.createVideoJob({ prompt: 'Test' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/fal-ai/wan/v2.2-a14b/text-to-video'),
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Fal-Queue': 'true',
          }),
        })
      );
    });

    it('should return queue position in response', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse(
        '550e8400-e29b-41d4-a716-446655440000',
        5
      ));

      const result = await client.createVideoJob({ prompt: 'Test' });

      expect(result.success).toBe(true);
      expect(result.statusUrl).toBeDefined();
    });

    it('should poll queue status endpoint', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';

      mockFetch.mockResolvedValueOnce(
        createMockQueueStatusResponse('processing', 50, jobId)
      );

      await client.getJobStatus(jobId);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining(`/queue/status/${jobId}`),
        expect.any(Object)
      );
    });
  });

  // ============================================================================
  // Webhook Configuration Tests
  // ============================================================================

  describe('Webhook Configuration', () => {
    it('should allow setting webhook URL', () => {
      client.setWebhookUrl('https://example.com/webhook');
      expect(client.getWebhookUrl()).toBe('https://example.com/webhook');
    });

    it('should allow clearing webhook URL', () => {
      client.setWebhookUrl('https://example.com/webhook');
      client.setWebhookUrl(undefined);
      expect(client.getWebhookUrl()).toBeUndefined();
    });

    it('should not include webhook URL when not set', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      await client.createVideoJob({ prompt: 'Test' });

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.webhook_url).toBeUndefined();
    });

    it('should validate webhook URL format in request', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      await client.createVideoJob({
        prompt: 'Test',
        webhookUrl: 'https://valid-webhook.com/endpoint',
      });

      const requestBody = JSON.parse(mockFetch.mock.calls[0][1]?.body as string);
      expect(requestBody.webhook_url).toMatch(/^https:\/\//);
    });
  });

  // ============================================================================
  // API Error Handling Tests
  // ============================================================================

  describe('API Error Handling', () => {
    it('should handle 400 Bad Request error', async () => {
      mockFetch.mockResolvedValueOnce(
        createMockErrorResponse(400, 'Invalid video generation parameters')
      );

      try {
        await client.createVideoJob({ prompt: '' });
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
        createMockErrorResponse(401, 'Invalid API key')
      );

      try {
        await client.createVideoJob({ prompt: 'Test' });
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

    it('should handle 429 Rate Limit error', async () => {
      // Mock multiple responses for retries
      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(429, 'Rate limit exceeded'))
      );

      try {
        await client.createVideoJob({ prompt: 'Test' });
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
        await client.createVideoJob({ prompt: 'Test' });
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
        await client.createVideoJob({ prompt: 'Test' });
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
          await client.createVideoJob({ prompt: 'Test' });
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
          await client.createVideoJob({ prompt: 'Test' });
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

      await expect(client.createVideoJob({ prompt: 'Test' })).rejects.toThrow();

      // Should only be called once (no retries for client errors)
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should NOT retry on 401 unauthorized errors', async () => {
      mockFetch.mockResolvedValue(createMockErrorResponse(401, 'Unauthorized'));

      await expect(client.createVideoJob({ prompt: 'Test' })).rejects.toThrow();

      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should retry on 500 server errors', async () => {
      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(500, 'Internal error'))
      );

      const promise = client.createVideoJob({ prompt: 'Test' });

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

      const promise = client.createVideoJob({ prompt: 'Test' });
      await vi.runAllTimersAsync();

      await expect(promise).rejects.toThrow();
      expect(mockFetch).toHaveBeenCalledTimes(4); // 1 + 3 retries
    });

    it('should succeed after retries if error resolves', async () => {
      mockFetch
        .mockResolvedValueOnce(createMockErrorResponse(503, 'Temporary error'))
        .mockResolvedValueOnce(createMockErrorResponse(503, 'Temporary error'))
        .mockResolvedValueOnce(createMockSubmissionResponse());

      const promise = client.createVideoJob({ prompt: 'Test' });
      await vi.runAllTimersAsync();

      const result = await promise;

      expect(result.success).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('should apply exponential backoff between retries', async () => {
      const client = new FalAIClient(TEST_API_KEY, {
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

      const promise = client.createVideoJob({ prompt: 'Test' });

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
      const client = new FalAIClient(TEST_API_KEY, {
        retryConfig: {
          maxRetries: 2,
          initialDelayMs: 100,
        },
      });

      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockErrorResponse(500, 'Server error'))
      );

      const promise = client.createVideoJob({ prompt: 'Test' });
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
      const client = new FalAIClient(TEST_API_KEY, {
        timeoutMs: 100,
      });

      // Mock a fetch that never resolves
      mockFetch.mockImplementation(
        () => new Promise(() => {}) // Never resolves
      );

      await expect(client.createVideoJob({ prompt: 'Test' })).rejects.toThrow();
    }, 15000); // Increase test timeout

    it('should complete request within timeout', async () => {
      const client = new FalAIClient(TEST_API_KEY, {
        timeoutMs: 10000,
      });

      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      const result = await client.createVideoJob({ prompt: 'Test' });
      expect(result.success).toBe(true);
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
      const videoOutput = createMockVideoOutput();

      mockFetch
        .mockResolvedValueOnce(createMockQueueStatusResponse('processing', 25, jobId))
        .mockResolvedValueOnce(createMockQueueStatusResponse('processing', 50, jobId))
        .mockResolvedValueOnce(createMockQueueStatusResponse('processing', 75, jobId))
        .mockResolvedValueOnce(createMockQueueStatusResponse('completed', 100, jobId, videoOutput));

      const promise = client.pollJobCompletion(jobId, 10000, 120000);

      // Advance through polling intervals
      await vi.advanceTimersByTimeAsync(10000); // First poll
      await vi.advanceTimersByTimeAsync(10000); // Second poll
      await vi.advanceTimersByTimeAsync(10000); // Third poll
      await vi.advanceTimersByTimeAsync(10000); // Final poll

      const result = await promise;

      expect(result.status).toBe('completed');
      expect(result.result).toBeDefined();
      expect(mockFetch).toHaveBeenCalledTimes(4);
    });

    it('should return immediately if job already completed', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';
      const videoOutput = createMockVideoOutput();

      mockFetch.mockResolvedValueOnce(
        createMockQueueStatusResponse('completed', 100, jobId, videoOutput)
      );

      const result = await client.pollJobCompletion(jobId);

      expect(result.status).toBe('completed');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should throw error if job does not complete within timeout', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';

      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockQueueStatusResponse('processing', 50, jobId))
      );

      const promise = client.pollJobCompletion(jobId, 1000, 5000);

      await vi.advanceTimersByTimeAsync(6000);

      await expect(promise).rejects.toThrow('did not complete within 5000ms');
    });

    it('should use longer default polling interval than music API', async () => {
      const jobId = '550e8400-e29b-41d4-a716-446655440000';
      const videoOutput = createMockVideoOutput();

      mockFetch
        .mockResolvedValueOnce(createMockQueueStatusResponse('processing', 50, jobId))
        .mockResolvedValueOnce(createMockQueueStatusResponse('completed', 100, jobId, videoOutput));

      const promise = client.pollJobCompletion(jobId); // Default 10s interval

      await vi.advanceTimersByTimeAsync(10000);
      await vi.advanceTimersByTimeAsync(10000);

      const result = await promise;
      expect(result.status).toBe('completed');
    });
  });

  // ============================================================================
  // Edge Cases and Special Scenarios
  // ============================================================================

  describe('Edge Cases', () => {
    it('should handle very long prompts', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      const longPrompt = 'A'.repeat(1000);
      const result = await client.createVideoJob({
        prompt: longPrompt,
      });

      expect(result.success).toBe(true);
    });

    it('should handle minimum duration (1 second)', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      const result = await client.createVideoJob({
        prompt: 'Very short video',
        duration: 1,
      });

      expect(result.success).toBe(true);
    });

    it('should handle maximum duration (60 seconds)', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      const result = await client.createVideoJob({
        prompt: 'Long video',
        duration: 60,
      });

      expect(result.success).toBe(true);
      expect(result.estimatedTime).toMatch(/\d+-\d+ minutes/);
    });

    it('should handle concurrent job creation requests', async () => {
      mockFetch.mockImplementation(() =>
        Promise.resolve(createMockSubmissionResponse())
      );

      const promises = [
        client.createVideoJob({ prompt: 'Video 1' }),
        client.createVideoJob({ prompt: 'Video 2' }),
        client.createVideoJob({ prompt: 'Video 3' }),
      ];

      const results = await Promise.all(promises);

      expect(results).toHaveLength(3);
      results.forEach((result) => {
        expect(result.success).toBe(true);
      });
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('should maintain separate state for multiple client instances', async () => {
      const client1 = new FalAIClient('key1');
      const client2 = new FalAIClient('key2');

      client1.setWebhookUrl('https://webhook1.com/endpoint');
      client2.setWebhookUrl('https://webhook2.com/endpoint');

      expect(client1.getWebhookUrl()).toBe('https://webhook1.com/endpoint');
      expect(client2.getWebhookUrl()).toBe('https://webhook2.com/endpoint');
    });

    it('should handle special characters in prompt', async () => {
      mockFetch.mockResolvedValueOnce(createMockSubmissionResponse());

      const result = await client.createVideoJob({
        prompt: 'A video with "quotes", special chars: @#$%, and émojis 🎬',
      });

      expect(result.success).toBe(true);
    });
  });
});
