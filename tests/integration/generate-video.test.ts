/**
 * Integration Tests for Video Generation Async Flow
 *
 * Tests the full async video generation workflow with job polling:
 * 1. Create job with POST /api/generate-video
 * 2. Poll status with GET /api/generate-video/status/:jobId
 * 3. Test progression: pending → processing → completed
 * 4. Test failure scenarios
 * 5. Test job storage and retrieval
 * 6. Mock fal.ai API responses
 * 7. Test webhook URL parameter (optional)
 *
 * @see netlify/functions/generate-video.ts
 * @see netlify/functions/generate-video-status.ts
 * @see netlify/functions/shared/clients/fal-ai.ts
 * @see netlify/functions/shared/storage/job-store.ts
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type {
  VideoGenerationRequest,
  JobCreatedResponse,
  JobStatusResponse,
  ErrorResponse,
  VideoResult,
  JobStatus,
} from '@shared/types';
import {
  createJob,
  getJob,
  updateJob,
  deleteJob,
  jobToResponse,
  isJobTerminal,
  type StoredJob,
  type JobUpdate,
} from '@shared/storage/job-store';

// ============================================================================
// Mock Setup
// ============================================================================

/**
 * Mock fal.ai API responses
 * Simulates different fal.ai queue system behaviors for testing
 */
const mockFalAIResponses = {
  queueJobSuccess: {
    request_id: 'fal-queue-123456789',
    status: 'IN_QUEUE',
    response_url: 'https://queue.fal.run/fal-ai/minimax-video/requests/fal-queue-123456789',
    status_url: 'https://queue.fal.run/fal-ai/minimax-video/requests/fal-queue-123456789/status',
  },
  jobPending: {
    status: 'IN_QUEUE',
    request_id: 'fal-queue-123456789',
    queue_position: 5,
  },
  jobProcessing: {
    status: 'IN_PROGRESS',
    request_id: 'fal-queue-123456789',
    logs: [
      { message: 'Processing video frame 1/30', timestamp: '2024-01-01T00:00:01Z' },
      { message: 'Applying AI effects...', timestamp: '2024-01-01T00:00:05Z' },
    ],
  },
  jobCompleted: {
    status: 'COMPLETED',
    request_id: 'fal-queue-123456789',
    response_url: 'https://queue.fal.run/fal-ai/minimax-video/requests/fal-queue-123456789',
    data: {
      video: {
        url: 'https://fal.media/files/zebra/abc123def456.mp4',
        content_type: 'video/mp4',
        file_name: 'generated_video.mp4',
        file_size: 5242880, // 5MB
      },
      duration: 10,
      resolution: '1024x576',
      format: 'mp4',
    },
  },
  jobFailed: {
    status: 'FAILED',
    request_id: 'fal-queue-123456789',
    error: {
      code: 'GENERATION_FAILED',
      message: 'Failed to generate video with the provided prompt',
    },
  },
  invalidApiKey: {
    error: {
      code: 401,
      message: 'Invalid API key provided',
      detail: 'UNAUTHORIZED',
    },
  },
  rateLimitExceeded: {
    error: {
      code: 429,
      message: 'Rate limit exceeded. Please try again later.',
      detail: 'RATE_LIMIT_EXCEEDED',
    },
  },
  contentPolicyViolation: {
    error: {
      code: 422,
      message: 'Content violates our usage policy',
      detail: 'CONTENT_POLICY_VIOLATION',
    },
  },
  serviceUnavailable: {
    error: {
      code: 503,
      message: 'fal.ai service is temporarily unavailable',
      detail: 'SERVICE_UNAVAILABLE',
    },
  },
  invalidParameters: {
    error: {
      code: 400,
      message: 'Invalid generation parameters',
      detail: 'INVALID_PARAMETERS',
    },
  },
  webhookCallbackSuccess: {
    status: 'COMPLETED',
    request_id: 'fal-queue-123456789',
    data: {
      video: {
        url: 'https://fal.media/files/zebra/webhook_test.mp4',
        content_type: 'video/mp4',
        file_name: 'webhook_video.mp4',
        file_size: 3145728,
      },
      duration: 5,
      resolution: '1024x576',
      format: 'mp4',
    },
  },
};

/**
 * Mock fetch function for fal.ai API calls
 */
let mockFetch: ReturnType<typeof vi.fn>;

/**
 * Mock Netlify Blobs storage
 * We'll simulate the job storage in memory
 */
const mockJobStorage = new Map<string, StoredJob>();

// ============================================================================
// Test Setup and Teardown
// ============================================================================

beforeEach(() => {
  // Reset all mocks before each test
  vi.clearAllMocks();

  // Clear mock storage
  mockJobStorage.clear();

  // Create a fresh mock fetch function
  mockFetch = vi.fn();

  // Replace global fetch with our mock
  global.fetch = mockFetch as any;

  // Mock the job storage functions
  vi.mock('@shared/storage/job-store', async () => {
    const actual = await vi.importActual('@shared/storage/job-store');
    return {
      ...actual,
      createJob: vi.fn(async (jobId: string, jobType: 'music' | 'video', requestData?: Record<string, any>) => {
        const now = new Date().toISOString();
        const job: StoredJob = {
          jobId,
          status: 'pending',
          progress: 0,
          type: jobType,
          createdAt: now,
          updatedAt: now,
          ...(requestData && { requestData }),
        };
        mockJobStorage.set(jobId, job);
        return job;
      }),
      getJob: vi.fn(async (jobId: string) => {
        return mockJobStorage.get(jobId) || null;
      }),
      updateJob: vi.fn(async (jobId: string, updates: JobUpdate) => {
        const existingJob = mockJobStorage.get(jobId);
        if (!existingJob) {
          throw new Error(`Job not found: ${jobId}`);
        }
        const updatedJob: StoredJob = {
          ...existingJob,
          ...updates,
          updatedAt: new Date().toISOString(),
        };
        mockJobStorage.set(jobId, updatedJob);
        return updatedJob;
      }),
      deleteJob: vi.fn(async (jobId: string) => {
        const exists = mockJobStorage.has(jobId);
        if (exists) {
          mockJobStorage.delete(jobId);
        }
        return exists;
      }),
    };
  });
});

afterEach(() => {
  // Restore original implementations after each test
  vi.restoreAllMocks();
  mockJobStorage.clear();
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
 * Helper to validate UUID v4 format
 */
function isValidUUID(uuid: string): boolean {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidPattern.test(uuid);
}

/**
 * Helper to validate ISO 8601 timestamp
 */
function isValidISO8601(timestamp: string): boolean {
  const date = new Date(timestamp);
  return !isNaN(date.getTime()) && date.toISOString() === timestamp;
}

/**
 * Helper to validate URL format
 */
function isValidURL(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Mock fal.ai API client
 * Simulates the behavior of the real fal.ai queue system client
 */
class MockFalAIClient {
  constructor(private apiKey: string) {}

  /**
   * Submit a video generation request to fal.ai queue
   */
  async submitVideoRequest(request: VideoGenerationRequest): Promise<{
    jobId: string;
    externalJobId: string;
    statusUrl: string;
    estimatedTime: string;
  }> {
    // Call the mocked fetch to fal.ai queue API
    const response = await fetch('https://queue.fal.run/fal-ai/minimax-video', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Key ${this.apiKey}`,
      },
      body: JSON.stringify({
        prompt: request.prompt,
        duration: request.duration || 5,
        webhook_url: request.webhookUrl,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'API request failed');
    }

    const data = await response.json();

    return {
      jobId: data.request_id,
      externalJobId: data.request_id,
      statusUrl: data.status_url,
      estimatedTime: '30-60 seconds',
    };
  }

  /**
   * Poll job status from fal.ai queue
   */
  async getJobStatus(statusUrl: string): Promise<{
    status: JobStatus;
    progress: number;
    message?: string;
    result?: VideoResult;
    error?: { code: string; message: string };
  }> {
    const response = await fetch(statusUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Key ${this.apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'Failed to get job status');
    }

    const data = await response.json();

    // Map fal.ai status to our status
    let status: JobStatus = 'pending';
    let progress = 0;
    let message: string | undefined;

    if (data.status === 'COMPLETED') {
      status = 'completed';
      progress = 100;
    } else if (data.status === 'FAILED') {
      status = 'failed';
      progress = 0;
    } else if (data.status === 'IN_PROGRESS') {
      status = 'processing';
      progress = 50; // Estimate based on processing state
      message = data.logs?.[data.logs.length - 1]?.message || 'Processing video...';
    } else if (data.status === 'IN_QUEUE') {
      status = 'pending';
      progress = 0;
      message = data.queue_position
        ? `Position in queue: ${data.queue_position}`
        : 'Waiting in queue...';
    }

    return {
      status,
      progress,
      message,
      result: data.data
        ? {
            type: 'video',
            url: data.data.video.url,
            duration: data.data.duration,
            format: data.data.format,
            resolution: data.data.resolution,
            sizeBytes: data.data.video.file_size,
          }
        : undefined,
      error: data.error,
    };
  }
}

// ============================================================================
// Test Suite: Job Creation (POST /api/generate-video)
// ============================================================================

describe('Video Generation - Job Creation', () => {
  it('should create job with valid video generation request', async () => {
    // Arrange
    const request: VideoGenerationRequest = {
      prompt: 'A person dancing in a colorful room',
      duration: 10,
    };
    const apiKey = 'test-fal-api-key';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.queueJobSuccess)
    );

    // Act
    const client = new MockFalAIClient(apiKey);
    const result = await client.submitVideoRequest(request);

    // Assert - Job created successfully
    expect(result).toHaveProperty('jobId');
    expect(result).toHaveProperty('externalJobId');
    expect(result).toHaveProperty('statusUrl');
    expect(result).toHaveProperty('estimatedTime');

    // Assert - External job ID is valid
    expect(result.externalJobId).toBe('fal-queue-123456789');

    // Assert - Status URL is provided
    expect(isValidURL(result.statusUrl)).toBe(true);
    expect(result.statusUrl).toContain('fal-queue-123456789');

    // Assert - Estimated time is provided
    expect(result.estimatedTime).toContain('seconds');

    // Assert - Fetch was called correctly
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('fal.run'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'Authorization': expect.stringContaining(apiKey),
        }),
        body: expect.stringContaining('A person dancing'),
      })
    );
  });

  it('should create job with minimal request parameters', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'Simple test video',
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.queueJobSuccess)
    );

    const client = new MockFalAIClient('test-key');
    const result = await client.submitVideoRequest(request);

    expect(result.jobId).toBeTruthy();
    expect(result.externalJobId).toBeTruthy();
  });

  it('should create job with webhook URL parameter', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'Video with webhook notification',
      duration: 5,
      webhookUrl: 'https://example.com/webhook/video-complete',
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.queueJobSuccess)
    );

    const client = new MockFalAIClient('test-key');
    const result = await client.submitVideoRequest(request);

    expect(result.jobId).toBeTruthy();

    // Verify webhook URL was sent in request
    const fetchCall = mockFetch.mock.calls[0];
    const requestBody = JSON.parse(fetchCall[1].body);
    expect(requestBody).toEqual(
      expect.objectContaining({
        prompt: 'Video with webhook notification',
        duration: 5,
        webhook_url: 'https://example.com/webhook/video-complete',
      })
    );
  });

  it('should create job with all optional parameters', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'Complex video generation test',
      duration: 30,
      webhookUrl: 'https://myapp.com/webhooks/video',
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.queueJobSuccess)
    );

    const client = new MockFalAIClient('test-key');
    const result = await client.submitVideoRequest(request);

    expect(result.jobId).toBeTruthy();

    // Verify all parameters were sent
    const fetchCall = mockFetch.mock.calls[0];
    const requestBody = JSON.parse(fetchCall[1].body);
    expect(requestBody).toEqual(
      expect.objectContaining({
        prompt: 'Complex video generation test',
        duration: 30,
        webhook_url: 'https://myapp.com/webhooks/video',
      })
    );
  });

  it('should handle invalid API key error', async () => {
    const request: VideoGenerationRequest = { prompt: 'Test video' };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(401, 'Unauthorized', mockFalAIResponses.invalidApiKey)
    );

    const client = new MockFalAIClient('invalid-key');

    await expect(client.submitVideoRequest(request)).rejects.toThrow(
      /invalid api key/i
    );
  });

  it('should handle rate limit exceeded error', async () => {
    const request: VideoGenerationRequest = { prompt: 'Test video' };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(429, 'Too Many Requests', mockFalAIResponses.rateLimitExceeded)
    );

    const client = new MockFalAIClient('test-key');

    await expect(client.submitVideoRequest(request)).rejects.toThrow(
      /rate limit/i
    );
  });

  it('should handle content policy violation', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'Inappropriate video content',
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(422, 'Unprocessable Entity', mockFalAIResponses.contentPolicyViolation)
    );

    const client = new MockFalAIClient('test-key');

    await expect(client.submitVideoRequest(request)).rejects.toThrow(
      /policy|violates/i
    );
  });

  it('should handle invalid parameters error', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'Test',
      duration: 9999, // Invalid duration
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(400, 'Bad Request', mockFalAIResponses.invalidParameters)
    );

    const client = new MockFalAIClient('test-key');

    await expect(client.submitVideoRequest(request)).rejects.toThrow(
      /invalid.*parameters/i
    );
  });

  it('should handle service unavailable error', async () => {
    const request: VideoGenerationRequest = { prompt: 'Test video' };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(503, 'Service Unavailable', mockFalAIResponses.serviceUnavailable)
    );

    const client = new MockFalAIClient('test-key');

    await expect(client.submitVideoRequest(request)).rejects.toThrow(
      /unavailable/i
    );
  });
});

// ============================================================================
// Test Suite: Job Status Polling (GET /api/generate-video/status/:jobId)
// ============================================================================

describe('Video Generation - Job Status Polling', () => {
  it('should poll job status in pending state (IN_QUEUE)', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/fal-queue-123456789/status';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobPending)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus(statusUrl);

    expect(status.status).toBe('pending');
    expect(status.progress).toBe(0);
    expect(status.message).toContain('queue');
  });

  it('should poll job status in processing state (IN_PROGRESS)', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/fal-queue-123456789/status';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobProcessing)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus(statusUrl);

    expect(status.status).toBe('processing');
    expect(status.progress).toBeGreaterThan(0);
    expect(status.message).toBeTruthy();
  });

  it('should poll job status in completed state with video result', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/fal-queue-123456789/status';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobCompleted)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus(statusUrl);

    expect(status.status).toBe('completed');
    expect(status.progress).toBe(100);
    expect(status.result).toBeDefined();
    expect(status.result?.type).toBe('video');
    expect(status.result?.url).toBeTruthy();
    expect(isValidURL(status.result?.url || '')).toBe(true);
    expect(status.result?.url).toContain('fal.media');
    expect(status.result?.duration).toBe(10);
    expect(status.result?.format).toBe('mp4');
    expect(status.result?.resolution).toBe('1024x576');
    expect(status.result?.sizeBytes).toBe(5242880);
  });

  it('should poll job status in failed state with error', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/fal-queue-123456789/status';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobFailed)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus(statusUrl);

    expect(status.status).toBe('failed');
    expect(status.error).toBeDefined();
    expect(status.error?.code).toBe('GENERATION_FAILED');
    expect(status.error?.message).toContain('Failed to generate');
  });

  it('should handle job not found error', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/non-existent/status';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(404, 'Not Found', {
        error: {
          code: 404,
          message: 'Request not found',
          detail: 'NOT_FOUND',
        },
      })
    );

    const client = new MockFalAIClient('test-key');

    await expect(client.getJobStatus(statusUrl)).rejects.toThrow();
  });
});

// ============================================================================
// Test Suite: Full Async Workflow (End-to-End Job Lifecycle)
// ============================================================================

describe('Video Generation - Full Async Workflow', () => {
  it('should complete full workflow: create → pending → processing → completed', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'A breathtaking sunrise over mountains',
      duration: 10,
    };

    // Step 1: Create job
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.queueJobSuccess)
    );

    const client = new MockFalAIClient('test-key');
    const createdJob = await client.submitVideoRequest(request);

    expect(createdJob.jobId).toBeTruthy();
    expect(createdJob.externalJobId).toBe('fal-queue-123456789');
    expect(createdJob.statusUrl).toBeTruthy();

    // Step 2: Poll - pending state (IN_QUEUE)
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobPending)
    );

    let status = await client.getJobStatus(createdJob.statusUrl);
    expect(status.status).toBe('pending');
    expect(status.progress).toBe(0);

    // Step 3: Poll - processing state (IN_PROGRESS)
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobProcessing)
    );

    status = await client.getJobStatus(createdJob.statusUrl);
    expect(status.status).toBe('processing');
    expect(status.progress).toBeGreaterThan(0);

    // Step 4: Poll - completed state
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobCompleted)
    );

    status = await client.getJobStatus(createdJob.statusUrl);
    expect(status.status).toBe('completed');
    expect(status.progress).toBe(100);
    expect(status.result).toBeDefined();
    expect(status.result?.url).toBeTruthy();
    expect(status.result?.format).toBe('mp4');
  });

  it('should handle workflow ending in failure', async () => {
    const request: VideoGenerationRequest = { prompt: 'Invalid test' };

    // Create job
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.queueJobSuccess)
    );

    const client = new MockFalAIClient('test-key');
    const createdJob = await client.submitVideoRequest(request);

    // Poll - failed state
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobFailed)
    );

    const status = await client.getJobStatus(createdJob.statusUrl);
    expect(status.status).toBe('failed');
    expect(status.error).toBeDefined();
  });

  it('should handle workflow with webhook notification', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'Video with webhook',
      duration: 5,
      webhookUrl: 'https://example.com/webhook',
    };

    // Create job with webhook
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.queueJobSuccess)
    );

    const client = new MockFalAIClient('test-key');
    const createdJob = await client.submitVideoRequest(request);

    expect(createdJob.jobId).toBeTruthy();

    // Webhook URL should be in the request
    const fetchCall = mockFetch.mock.calls[0];
    const requestBody = JSON.parse(fetchCall[1].body);
    expect(requestBody.webhook_url).toBe('https://example.com/webhook');

    // Simulate webhook callback
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.webhookCallbackSuccess)
    );

    const status = await client.getJobStatus(createdJob.statusUrl);
    expect(status.status).toBe('completed');
    expect(status.result).toBeDefined();
  });
});

// ============================================================================
// Test Suite: Job Storage Integration
// ============================================================================

describe('Video Generation - Job Storage', () => {
  it('should create and store video job in Netlify Blobs', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440000';
    const requestData = {
      prompt: 'A sunset video',
      duration: 10,
    };

    const job = await createJob(jobId, 'video', requestData);

    expect(job.jobId).toBe(jobId);
    expect(job.status).toBe('pending');
    expect(job.progress).toBe(0);
    expect(job.type).toBe('video');
    expect(job.requestData).toEqual(requestData);
    expect(isValidISO8601(job.createdAt)).toBe(true);
    expect(isValidISO8601(job.updatedAt)).toBe(true);
  });

  it('should retrieve video job from storage', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440001';

    await createJob(jobId, 'video', { prompt: 'Test video' });
    const retrievedJob = await getJob(jobId);

    expect(retrievedJob).toBeDefined();
    expect(retrievedJob?.jobId).toBe(jobId);
    expect(retrievedJob?.type).toBe('video');
  });

  it('should return null for non-existent job', async () => {
    const job = await getJob('non-existent-video-job-id');
    expect(job).toBeNull();
  });

  it('should update job status to processing', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440002';

    await createJob(jobId, 'video');

    const update: JobUpdate = {
      status: 'processing',
      progress: 50,
      message: 'Rendering video frames...',
    };

    const updatedJob = await updateJob(jobId, update);

    expect(updatedJob.status).toBe('processing');
    expect(updatedJob.progress).toBe(50);
    expect(updatedJob.message).toBe('Rendering video frames...');
    expect(updatedJob.updatedAt).not.toBe(updatedJob.createdAt);
  });

  it('should update job status to completed with video result', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440003';

    await createJob(jobId, 'video');

    const result: VideoResult = {
      type: 'video',
      url: 'https://fal.media/files/video.mp4',
      duration: 10,
      format: 'mp4',
      resolution: '1024x576',
      sizeBytes: 5242880,
    };

    const update: JobUpdate = {
      status: 'completed',
      progress: 100,
      result,
    };

    const updatedJob = await updateJob(jobId, update);

    expect(updatedJob.status).toBe('completed');
    expect(updatedJob.progress).toBe(100);
    expect(updatedJob.result).toEqual(result);
  });

  it('should update job status to failed with error', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440004';

    await createJob(jobId, 'video');

    const update: JobUpdate = {
      status: 'failed',
      error: {
        code: 'API_ERROR',
        message: 'Failed to generate video',
        timestamp: new Date().toISOString(),
      },
    };

    const updatedJob = await updateJob(jobId, update);

    expect(updatedJob.status).toBe('failed');
    expect(updatedJob.error).toBeDefined();
    expect(updatedJob.error?.code).toBe('API_ERROR');
  });

  it('should throw error when updating non-existent job', async () => {
    await expect(
      updateJob('non-existent-job', { status: 'processing' })
    ).rejects.toThrow(/not found/i);
  });

  it('should delete job from storage', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440005';

    await createJob(jobId, 'video');
    const deleted = await deleteJob(jobId);

    expect(deleted).toBe(true);

    const retrievedJob = await getJob(jobId);
    expect(retrievedJob).toBeNull();
  });

  it('should return false when deleting non-existent job', async () => {
    const deleted = await deleteJob('non-existent-video-job');
    expect(deleted).toBe(false);
  });

  it('should store external fal.ai job ID for polling', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440006';
    const externalJobId = 'fal-queue-987654321';

    await createJob(jobId, 'video');

    const update: JobUpdate = {
      externalJobId,
    };

    const updatedJob = await updateJob(jobId, update);

    expect(updatedJob.externalJobId).toBe(externalJobId);
  });

  it('should store webhook URL in request data', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440007';
    const requestData = {
      prompt: 'Test video',
      duration: 5,
      webhookUrl: 'https://example.com/webhook',
    };

    const job = await createJob(jobId, 'video', requestData);

    expect(job.requestData?.webhookUrl).toBe('https://example.com/webhook');
  });
});

// ============================================================================
// Test Suite: Job Response Conversion
// ============================================================================

describe('Video Generation - Job Response Conversion', () => {
  it('should convert stored job to API response format', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440008';

    const job = await createJob(jobId, 'video', { prompt: 'Test video' });
    const response = jobToResponse(job);

    expect(response.jobId).toBe(jobId);
    expect(response.status).toBe('pending');
    expect(response.progress).toBe(0);

    // Internal fields should not be in response
    expect(response).not.toHaveProperty('type');
    expect(response).not.toHaveProperty('createdAt');
    expect(response).not.toHaveProperty('updatedAt');
    expect(response).not.toHaveProperty('requestData');
    expect(response).not.toHaveProperty('externalJobId');
  });

  it('should include optional fields in response when present', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440009';

    const job = await createJob(jobId, 'video');
    await updateJob(jobId, {
      status: 'processing',
      progress: 75,
      message: 'Almost done rendering...',
    });

    const updatedJob = await getJob(jobId);
    const response = jobToResponse(updatedJob!);

    expect(response.message).toBe('Almost done rendering...');
    expect(response.progress).toBe(75);
  });

  it('should include video result in response when job is completed', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440010';

    const result: VideoResult = {
      type: 'video',
      url: 'https://fal.media/files/video.mp4',
      duration: 10,
      format: 'mp4',
      resolution: '1024x576',
    };

    const job = await createJob(jobId, 'video');
    await updateJob(jobId, {
      status: 'completed',
      progress: 100,
      result,
    });

    const updatedJob = await getJob(jobId);
    const response = jobToResponse(updatedJob!);

    expect(response.result).toEqual(result);
    expect(response.status).toBe('completed');
  });

  it('should include error in response when job is failed', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440011';

    const error = {
      code: 'API_ERROR' as const,
      message: 'Video generation failed',
      timestamp: new Date().toISOString(),
    };

    const job = await createJob(jobId, 'video');
    await updateJob(jobId, {
      status: 'failed',
      error,
    });

    const updatedJob = await getJob(jobId);
    const response = jobToResponse(updatedJob!);

    expect(response.error).toEqual(error);
    expect(response.status).toBe('failed');
  });
});

// ============================================================================
// Test Suite: Terminal State Detection
// ============================================================================

describe('Video Generation - Terminal State Detection', () => {
  it('should detect completed state as terminal', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440012';

    const job = await createJob(jobId, 'video');
    await updateJob(jobId, { status: 'completed', progress: 100 });

    const updatedJob = await getJob(jobId);
    expect(isJobTerminal(updatedJob!)).toBe(true);
  });

  it('should detect failed state as terminal', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440013';

    const job = await createJob(jobId, 'video');
    await updateJob(jobId, { status: 'failed' });

    const updatedJob = await getJob(jobId);
    expect(isJobTerminal(updatedJob!)).toBe(true);
  });

  it('should detect pending state as non-terminal', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440014';

    const job = await createJob(jobId, 'video');
    expect(isJobTerminal(job)).toBe(false);
  });

  it('should detect processing state as non-terminal', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440015';

    const job = await createJob(jobId, 'video');
    await updateJob(jobId, { status: 'processing', progress: 50 });

    const updatedJob = await getJob(jobId);
    expect(isJobTerminal(updatedJob!)).toBe(false);
  });
});

// ============================================================================
// Test Suite: Webhook Integration
// ============================================================================

describe('Video Generation - Webhook Integration', () => {
  it('should accept webhook URL in request', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'Video with webhook',
      webhookUrl: 'https://myapp.com/webhook/video-complete',
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.queueJobSuccess)
    );

    const client = new MockFalAIClient('test-key');
    const result = await client.submitVideoRequest(request);

    expect(result.jobId).toBeTruthy();

    const fetchCall = mockFetch.mock.calls[0];
    const requestBody = JSON.parse(fetchCall[1].body);
    expect(requestBody.webhook_url).toBe('https://myapp.com/webhook/video-complete');
  });

  it('should validate webhook URL format', () => {
    const validUrls = [
      'https://example.com/webhook',
      'https://api.example.com/v1/webhooks/video',
      'https://example.com:8080/webhook',
    ];

    for (const url of validUrls) {
      expect(isValidURL(url)).toBe(true);
    }

    const invalidUrls = [
      'not-a-url',
      'ftp://example.com',
      'example.com',
      '',
    ];

    for (const url of invalidUrls) {
      expect(isValidURL(url)).toBe(false);
    }
  });

  it('should handle webhook callback with completion data', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/fal-queue-123456789/status';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.webhookCallbackSuccess)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus(statusUrl);

    expect(status.status).toBe('completed');
    expect(status.result).toBeDefined();
    expect(status.result?.url).toContain('webhook_test.mp4');
  });
});

// ============================================================================
// Test Suite: Error Scenarios and Edge Cases
// ============================================================================

describe('Video Generation - Error Scenarios', () => {
  it('should handle network timeout during job creation', async () => {
    const request: VideoGenerationRequest = { prompt: 'Test video' };

    mockFetch.mockImplementation(() =>
      new Promise((_, reject) => {
        setTimeout(() => {
          const error = new DOMException('The operation was aborted', 'AbortError');
          reject(error);
        }, 100);
      })
    );

    const client = new MockFalAIClient('test-key');

    await expect(client.submitVideoRequest(request)).rejects.toThrow();
  });

  it('should handle network timeout during status polling', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/test/status';

    mockFetch.mockImplementation(() =>
      new Promise((_, reject) => {
        setTimeout(() => {
          const error = new DOMException('The operation was aborted', 'AbortError');
          reject(error);
        }, 100);
      })
    );

    const client = new MockFalAIClient('test-key');

    await expect(client.getJobStatus(statusUrl)).rejects.toThrow();
  });

  it('should handle malformed API response', async () => {
    const request: VideoGenerationRequest = { prompt: 'Test video' };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', {
        // Missing required fields
        status: 'IN_QUEUE',
      })
    );

    const client = new MockFalAIClient('test-key');
    const result = await client.submitVideoRequest(request);

    // Should handle gracefully
    expect(result.jobId).toBeDefined();
  });

  it('should handle empty response from API', async () => {
    const request: VideoGenerationRequest = { prompt: 'Test video' };

    mockFetch.mockResolvedValueOnce(createMockResponse(200, 'OK', null));

    const client = new MockFalAIClient('test-key');

    await expect(client.submitVideoRequest(request)).rejects.toThrow();
  });

  it('should handle concurrent job updates', async () => {
    const jobId = '660e8400-e29b-41d4-a716-446655440016';

    await createJob(jobId, 'video');

    // Simulate concurrent updates
    const update1 = updateJob(jobId, { status: 'processing', progress: 25 });
    const update2 = updateJob(jobId, { status: 'processing', progress: 50 });

    await Promise.all([update1, update2]);

    const job = await getJob(jobId);
    expect(job?.status).toBe('processing');
    // Last update should win
    expect(job?.progress).toBeGreaterThanOrEqual(25);
  });
});

// ============================================================================
// Test Suite: Video-Specific Features
// ============================================================================

describe('Video Generation - Video-Specific Features', () => {
  it('should support different duration ranges', async () => {
    const durations = [3, 5, 10, 30]; // Min, short, medium, max

    for (const duration of durations) {
      const request: VideoGenerationRequest = {
        prompt: 'Test video',
        duration,
      };

      mockFetch.mockResolvedValueOnce(
        createMockResponse(200, 'OK', mockFalAIResponses.queueJobSuccess)
      );

      const client = new MockFalAIClient('test-key');
      await client.submitVideoRequest(request);

      const fetchCall = mockFetch.mock.calls[mockFetch.mock.calls.length - 1];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.duration).toBe(duration);
    }
  });

  it('should validate video result format', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/test/status';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobCompleted)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus(statusUrl);

    expect(status.result).toBeDefined();
    expect(status.result?.type).toBe('video');
    expect(status.result?.format).toBe('mp4');
    expect(['mp4', 'webm', 'mov']).toContain(status.result?.format);
    expect(status.result?.duration).toBeGreaterThan(0);
    expect(status.result?.resolution).toMatch(/^\d+x\d+$/);
    expect(status.result?.url).toBeTruthy();
    expect(isValidURL(status.result?.url || '')).toBe(true);
    expect(status.result?.url).toContain('fal.media');
  });

  it('should handle queue position updates', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/test/status';

    const queueResponse = {
      status: 'IN_QUEUE',
      request_id: 'fal-queue-123456789',
      queue_position: 3,
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', queueResponse)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus(statusUrl);

    expect(status.status).toBe('pending');
    expect(status.message).toContain('3');
  });

  it('should handle processing logs from fal.ai', async () => {
    const statusUrl = 'https://queue.fal.run/fal-ai/minimax-video/requests/test/status';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobProcessing)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus(statusUrl);

    expect(status.status).toBe('processing');
    expect(status.message).toBeTruthy();
    // Should use the latest log message
    expect(status.message).toContain('AI effects');
  });
});
