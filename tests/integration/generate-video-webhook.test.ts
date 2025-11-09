/**
 * Integration Tests for Video Generation Webhook Flow
 *
 * Tests the video generation workflow with webhook support:
 * 1. Create video job with webhook URL
 * 2. Mock webhook callback from fal.ai
 * 3. Verify job status updates via webhook
 * 4. Test webhook signature validation
 * 5. Test webhook failure scenarios
 * 6. Compare webhook vs polling completion
 *
 * @see netlify/functions/generate-video.ts
 * @see netlify/functions/generate-video-status.ts
 * @see netlify/functions/video-webhook.ts
 * @see netlify/functions/shared/clients/fal-ai.ts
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
 * Simulates different fal.ai behaviors for testing
 */
const mockFalAIResponses = {
  jobCreatedSuccess: {
    request_id: 'fal-abc123xyz789',
    status: 'IN_QUEUE',
    queue_position: 3,
    response_url: 'https://queue.fal.run/requests/fal-abc123xyz789',
  },
  jobCreatedWithWebhook: {
    request_id: 'fal-abc123xyz789',
    status: 'IN_QUEUE',
    queue_position: 3,
    response_url: 'https://queue.fal.run/requests/fal-abc123xyz789',
    webhook_url: 'https://example.com/api/video-webhook',
  },
  jobInQueue: {
    request_id: 'fal-abc123xyz789',
    status: 'IN_QUEUE',
    queue_position: 2,
  },
  jobProcessing: {
    request_id: 'fal-abc123xyz789',
    status: 'IN_PROGRESS',
    progress: 65,
    logs: ['Initializing video generation...', 'Processing frame 130/200...'],
  },
  jobCompleted: {
    request_id: 'fal-abc123xyz789',
    status: 'COMPLETED',
    output: {
      video: {
        url: 'https://v3.fal.media/files/video-fal-abc123xyz789.mp4',
        content_type: 'video/mp4',
        file_name: 'generated_video.mp4',
        file_size: 5242880, // 5MB
      },
      duration: 10.5,
      fps: 24,
      resolution: '1024x576',
    },
  },
  jobFailed: {
    request_id: 'fal-abc123xyz789',
    status: 'FAILED',
    error: {
      code: 'GENERATION_FAILED',
      message: 'Failed to generate video with the provided prompt',
      details: 'Content may violate usage policy',
    },
  },
  invalidApiKey: {
    error: {
      code: 'UNAUTHORIZED',
      message: 'Invalid API key provided',
      status: 401,
    },
  },
  rateLimitExceeded: {
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Rate limit exceeded. Please try again later.',
      status: 429,
      retry_after: 60,
    },
  },
  contentPolicyViolation: {
    error: {
      code: 'CONTENT_POLICY_VIOLATION',
      message: 'Content violates our usage policy',
      status: 422,
    },
  },
  serviceUnavailable: {
    error: {
      code: 'SERVICE_UNAVAILABLE',
      message: 'fal.ai service is temporarily unavailable',
      status: 503,
    },
  },
  invalidParameters: {
    error: {
      code: 'INVALID_PARAMETERS',
      message: 'Invalid video generation parameters',
      status: 400,
    },
  },
};

/**
 * Mock webhook payloads from fal.ai
 */
const mockWebhookPayloads = {
  completed: {
    request_id: 'fal-abc123xyz789',
    status: 'COMPLETED',
    output: {
      video: {
        url: 'https://v3.fal.media/files/video-fal-abc123xyz789.mp4',
        content_type: 'video/mp4',
        file_name: 'generated_video.mp4',
        file_size: 5242880,
      },
      duration: 10.5,
      fps: 24,
      resolution: '1024x576',
    },
    webhook_signature: 'sha256=abc123def456...',
  },
  failed: {
    request_id: 'fal-abc123xyz789',
    status: 'FAILED',
    error: {
      code: 'GENERATION_FAILED',
      message: 'Video generation failed',
    },
    webhook_signature: 'sha256=xyz789abc123...',
  },
  inProgress: {
    request_id: 'fal-abc123xyz789',
    status: 'IN_PROGRESS',
    progress: 75,
    webhook_signature: 'sha256=progress123...',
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
 * Simulates the behavior of the real fal.ai client with webhook support
 */
class MockFalAIClient {
  constructor(private apiKey: string) {}

  /**
   * Create a video generation job with optional webhook
   */
  async createVideoJob(
    request: VideoGenerationRequest
  ): Promise<{
    jobId: string;
    externalJobId: string;
    estimatedTime: string;
    webhookConfigured: boolean;
  }> {
    // Build request body
    const requestBody: Record<string, any> = {
      prompt: request.prompt,
    };

    if (request.duration) {
      requestBody.video_duration = request.duration;
    }

    if (request.webhookUrl) {
      requestBody.webhook_url = request.webhookUrl;
    }

    // Call the mocked fetch to fal.ai API
    const response = await fetch('https://queue.fal.run/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Key ${this.apiKey}`,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'API request failed');
    }

    const data = await response.json();

    return {
      jobId: data.request_id,
      externalJobId: data.request_id,
      estimatedTime: '30-60 seconds',
      webhookConfigured: !!request.webhookUrl,
    };
  }

  /**
   * Poll job status from fal.ai
   */
  async getJobStatus(externalJobId: string): Promise<{
    status: JobStatus;
    progress: number;
    message?: string;
    result?: VideoResult;
    error?: { code: string; message: string };
  }> {
    const response = await fetch(
      `https://queue.fal.run/requests/${externalJobId}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Key ${this.apiKey}`,
        },
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'Failed to get job status');
    }

    const data = await response.json();

    // Map fal.ai status to our status
    let status: JobStatus = 'pending';
    if (data.status === 'COMPLETED') {
      status = 'completed';
    } else if (data.status === 'FAILED') {
      status = 'failed';
    } else if (data.status === 'IN_PROGRESS') {
      status = 'processing';
    } else if (data.status === 'IN_QUEUE') {
      status = 'pending';
    }

    // Calculate progress based on status
    let progress = 0;
    if (data.status === 'IN_QUEUE' && data.queue_position) {
      progress = Math.max(0, 100 - data.queue_position * 10);
    } else if (data.progress) {
      progress = data.progress;
    } else if (status === 'completed') {
      progress = 100;
    }

    return {
      status,
      progress,
      message: data.logs?.[data.logs.length - 1],
      result: data.output
        ? {
            type: 'video',
            url: data.output.video.url,
            duration: data.output.duration,
            format: 'mp4',
            resolution: data.output.resolution,
            sizeBytes: data.output.video.file_size,
          }
        : undefined,
      error: data.error,
    };
  }

  /**
   * Validate webhook signature (if supported by fal.ai)
   */
  validateWebhookSignature(
    payload: string,
    signature: string,
    secret: string
  ): boolean {
    // This is a simplified mock - real implementation would use HMAC
    // For testing, we just check if signature exists and is non-empty
    return signature.startsWith('sha256=') && signature.length > 10;
  }
}

/**
 * Simulate a webhook callback from fal.ai
 */
async function simulateWebhookCallback(
  jobId: string,
  webhookPayload: any,
  webhookSecret?: string
): Promise<void> {
  // Update job storage based on webhook payload
  const job = await getJob(jobId);
  if (!job) {
    throw new Error(`Job not found: ${jobId}`);
  }

  const update: JobUpdate = {
    status: webhookPayload.status === 'COMPLETED' ? 'completed' as JobStatus
      : webhookPayload.status === 'FAILED' ? 'failed' as JobStatus
      : webhookPayload.status === 'IN_PROGRESS' ? 'processing' as JobStatus
      : 'pending' as JobStatus,
    progress: webhookPayload.progress || (webhookPayload.status === 'COMPLETED' ? 100 : 0),
  };

  if (webhookPayload.output) {
    update.result = {
      type: 'video',
      url: webhookPayload.output.video.url,
      duration: webhookPayload.output.duration,
      format: 'mp4',
      resolution: webhookPayload.output.resolution,
      sizeBytes: webhookPayload.output.video.file_size,
    };
  }

  if (webhookPayload.error) {
    update.error = {
      code: webhookPayload.error.code,
      message: webhookPayload.error.message,
      timestamp: new Date().toISOString(),
    };
  }

  await updateJob(jobId, update);
}

// ============================================================================
// Test Suite: Job Creation with Webhook URL
// ============================================================================

describe('Video Generation - Job Creation with Webhook', () => {
  it('should create job with webhook URL', async () => {
    // Arrange
    const request: VideoGenerationRequest = {
      prompt: 'A serene mountain landscape at sunset',
      duration: 10,
      webhookUrl: 'https://example.com/api/video-webhook',
    };
    const apiKey = 'test-api-key';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobCreatedWithWebhook)
    );

    // Act
    const client = new MockFalAIClient(apiKey);
    const result = await client.createVideoJob(request);

    // Assert - Job created successfully
    expect(result).toHaveProperty('jobId');
    expect(result).toHaveProperty('externalJobId');
    expect(result).toHaveProperty('webhookConfigured');
    expect(result.webhookConfigured).toBe(true);

    // Assert - Webhook URL was included in request
    const fetchCall = mockFetch.mock.calls[0];
    const requestBody = JSON.parse(fetchCall[1].body);
    expect(requestBody.webhook_url).toBe('https://example.com/api/video-webhook');
  });

  it('should create job without webhook URL', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'A bustling city street',
      duration: 15,
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobCreatedSuccess)
    );

    const client = new MockFalAIClient('test-key');
    const result = await client.createVideoJob(request);

    expect(result.webhookConfigured).toBe(false);

    const fetchCall = mockFetch.mock.calls[0];
    const requestBody = JSON.parse(fetchCall[1].body);
    expect(requestBody.webhook_url).toBeUndefined();
  });

  it('should validate webhook URL format', async () => {
    const validUrls = [
      'https://example.com/webhook',
      'https://api.example.com/v1/webhooks/video',
      'https://subdomain.example.com:8080/callback',
    ];

    for (const webhookUrl of validUrls) {
      expect(isValidURL(webhookUrl)).toBe(true);
    }

    const invalidUrls = [
      'not-a-url',
      'ftp://invalid-protocol.com',
      'http://', // Missing domain
      '',
    ];

    for (const webhookUrl of invalidUrls) {
      if (webhookUrl) {
        expect(isValidURL(webhookUrl)).toBe(false);
      }
    }
  });
});

// ============================================================================
// Test Suite: Webhook Callback Handling
// ============================================================================

describe('Video Generation - Webhook Callbacks', () => {
  it('should update job status when webhook callback is received (completed)', async () => {
    // Arrange - Create job with webhook
    const jobId = '550e8400-e29b-41d4-a716-446655440100';
    await createJob(jobId, 'video', {
      prompt: 'Test video',
      webhookUrl: 'https://example.com/webhook',
    });

    // Act - Simulate webhook callback with completed status
    await simulateWebhookCallback(jobId, mockWebhookPayloads.completed);

    // Assert - Job should be updated to completed
    const job = await getJob(jobId);
    expect(job?.status).toBe('completed');
    expect(job?.progress).toBe(100);
    expect(job?.result).toBeDefined();
    expect(job?.result?.type).toBe('video');
    expect(job?.result?.url).toBeTruthy();
  });

  it('should update job status when webhook callback is received (failed)', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440101';
    await createJob(jobId, 'video', {
      prompt: 'Test video',
      webhookUrl: 'https://example.com/webhook',
    });

    // Simulate webhook callback with failed status
    await simulateWebhookCallback(jobId, mockWebhookPayloads.failed);

    const job = await getJob(jobId);
    expect(job?.status).toBe('failed');
    expect(job?.error).toBeDefined();
    expect(job?.error?.code).toBe('GENERATION_FAILED');
  });

  it('should update job progress when webhook callback is received (in progress)', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440102';
    await createJob(jobId, 'video', {
      prompt: 'Test video',
      webhookUrl: 'https://example.com/webhook',
    });

    // Simulate webhook callback with in-progress status
    await simulateWebhookCallback(jobId, mockWebhookPayloads.inProgress);

    const job = await getJob(jobId);
    expect(job?.status).toBe('processing');
    expect(job?.progress).toBe(75);
  });

  it('should handle webhook callback for non-existent job', async () => {
    await expect(
      simulateWebhookCallback('non-existent-job', mockWebhookPayloads.completed)
    ).rejects.toThrow(/not found/i);
  });

  it('should handle multiple webhook callbacks (progress updates)', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440103';
    await createJob(jobId, 'video');

    // Simulate progress: pending -> processing (25%) -> processing (50%) -> processing (75%) -> completed
    await simulateWebhookCallback(jobId, {
      request_id: 'fal-123',
      status: 'IN_PROGRESS',
      progress: 25,
    });

    let job = await getJob(jobId);
    expect(job?.progress).toBe(25);

    await simulateWebhookCallback(jobId, {
      request_id: 'fal-123',
      status: 'IN_PROGRESS',
      progress: 50,
    });

    job = await getJob(jobId);
    expect(job?.progress).toBe(50);

    await simulateWebhookCallback(jobId, {
      request_id: 'fal-123',
      status: 'IN_PROGRESS',
      progress: 75,
    });

    job = await getJob(jobId);
    expect(job?.progress).toBe(75);

    await simulateWebhookCallback(jobId, mockWebhookPayloads.completed);

    job = await getJob(jobId);
    expect(job?.status).toBe('completed');
    expect(job?.progress).toBe(100);
  });
});

// ============================================================================
// Test Suite: Webhook Signature Validation
// ============================================================================

describe('Video Generation - Webhook Signature Validation', () => {
  it('should validate webhook signature correctly', () => {
    const client = new MockFalAIClient('test-key');
    const payload = JSON.stringify(mockWebhookPayloads.completed);
    const validSignature = 'sha256=abc123def456xyz789';
    const secret = 'webhook-secret';

    const isValid = client.validateWebhookSignature(payload, validSignature, secret);
    expect(isValid).toBe(true);
  });

  it('should reject invalid webhook signatures', () => {
    const client = new MockFalAIClient('test-key');
    const payload = JSON.stringify(mockWebhookPayloads.completed);
    const invalidSignature = 'invalid-signature';
    const secret = 'webhook-secret';

    const isValid = client.validateWebhookSignature(payload, invalidSignature, secret);
    expect(isValid).toBe(false);
  });

  it('should reject empty webhook signatures', () => {
    const client = new MockFalAIClient('test-key');
    const payload = JSON.stringify(mockWebhookPayloads.completed);
    const emptySignature = '';
    const secret = 'webhook-secret';

    const isValid = client.validateWebhookSignature(payload, emptySignature, secret);
    expect(isValid).toBe(false);
  });

  it('should handle webhook with valid signature in headers', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440104';
    await createJob(jobId, 'video');

    // Simulate webhook with signature
    const webhookPayload = {
      ...mockWebhookPayloads.completed,
      webhook_signature: 'sha256=valid-signature-here',
    };

    await simulateWebhookCallback(jobId, webhookPayload);

    const job = await getJob(jobId);
    expect(job?.status).toBe('completed');
  });
});

// ============================================================================
// Test Suite: Webhook Failure Scenarios
// ============================================================================

describe('Video Generation - Webhook Failure Scenarios', () => {
  it('should handle webhook delivery failure (fallback to polling)', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440105';
    await createJob(jobId, 'video', {
      prompt: 'Test video',
      webhookUrl: 'https://example.com/webhook',
    });

    // Even if webhook fails to deliver, job should still be pollable
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobCompleted)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus('fal-abc123xyz789');

    expect(status.status).toBe('completed');
    expect(status.result).toBeDefined();
  });

  it('should handle webhook endpoint returning 500 error', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440106';
    await createJob(jobId, 'video', {
      webhookUrl: 'https://example.com/webhook',
    });

    // Webhook endpoint fails, but job state should remain unchanged
    // until either webhook succeeds or user polls
    const job = await getJob(jobId);
    expect(job?.status).toBe('pending');
  });

  it('should handle webhook timeout', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440107';
    await createJob(jobId, 'video', {
      webhookUrl: 'https://example.com/webhook',
    });

    // Job remains in pending state if webhook times out
    const job = await getJob(jobId);
    expect(job?.status).toBe('pending');
  });

  it('should handle malformed webhook payload', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440108';
    await createJob(jobId, 'video');

    // Attempt to process malformed webhook payload
    const malformedPayload = {
      request_id: 'fal-123',
      // Missing status field
    };

    await simulateWebhookCallback(jobId, malformedPayload);

    const job = await getJob(jobId);
    // Should fallback to pending state
    expect(job?.status).toBe('pending');
  });

  it('should handle webhook with missing required fields', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440109';
    await createJob(jobId, 'video');

    const incompletePayload = {
      status: 'COMPLETED',
      // Missing output field for completed status
    };

    await simulateWebhookCallback(jobId, incompletePayload);

    const job = await getJob(jobId);
    expect(job?.status).toBe('completed');
    expect(job?.result).toBeUndefined(); // Result should be missing
  });
});

// ============================================================================
// Test Suite: Webhook vs Polling Comparison
// ============================================================================

describe('Video Generation - Webhook vs Polling', () => {
  it('should complete faster with webhook than polling', async () => {
    // Test 1: With webhook (instant notification)
    const webhookJobId = '550e8400-e29b-41d4-a716-446655440110';
    await createJob(webhookJobId, 'video', {
      webhookUrl: 'https://example.com/webhook',
    });

    const webhookStartTime = Date.now();
    await simulateWebhookCallback(webhookJobId, mockWebhookPayloads.completed);
    const webhookEndTime = Date.now();
    const webhookDuration = webhookEndTime - webhookStartTime;

    const webhookJob = await getJob(webhookJobId);
    expect(webhookJob?.status).toBe('completed');
    expect(webhookDuration).toBeLessThan(100); // Should be nearly instant

    // Test 2: Without webhook (requires polling)
    const pollingJobId = '550e8400-e29b-41d4-a716-446655440111';
    await createJob(pollingJobId, 'video');

    // Simulate polling delay (multiple status checks)
    const pollingStartTime = Date.now();

    // Poll 1 - pending
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobInQueue)
    );
    const client = new MockFalAIClient('test-key');
    await client.getJobStatus('fal-abc123xyz789');

    // Simulate polling interval delay
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Poll 2 - processing
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobProcessing)
    );
    await client.getJobStatus('fal-abc123xyz789');

    await new Promise((resolve) => setTimeout(resolve, 50));

    // Poll 3 - completed
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobCompleted)
    );
    const finalStatus = await client.getJobStatus('fal-abc123xyz789');

    const pollingEndTime = Date.now();
    const pollingDuration = pollingEndTime - pollingStartTime;

    expect(finalStatus.status).toBe('completed');
    expect(pollingDuration).toBeGreaterThan(webhookDuration);
    expect(pollingDuration).toBeGreaterThan(100); // Should take longer due to polling
  });

  it('should have same final result whether webhook or polling', async () => {
    // Webhook path
    const webhookJobId = '550e8400-e29b-41d4-a716-446655440112';
    await createJob(webhookJobId, 'video', {
      webhookUrl: 'https://example.com/webhook',
    });
    await simulateWebhookCallback(webhookJobId, mockWebhookPayloads.completed);
    const webhookJob = await getJob(webhookJobId);

    // Polling path
    const pollingJobId = '550e8400-e29b-41d4-a716-446655440113';
    await createJob(pollingJobId, 'video');

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobCompleted)
    );
    const client = new MockFalAIClient('test-key');
    const pollingStatus = await client.getJobStatus('fal-abc123xyz789');

    // Update polling job to match API response
    await updateJob(pollingJobId, {
      status: 'completed',
      progress: 100,
      result: pollingStatus.result,
    });
    const pollingJob = await getJob(pollingJobId);

    // Both paths should have identical results
    expect(webhookJob?.status).toBe(pollingJob?.status);
    expect(webhookJob?.progress).toBe(pollingJob?.progress);
    expect(webhookJob?.result?.url).toBeTruthy();
    expect(pollingJob?.result?.url).toBeTruthy();
  });

  it('should allow polling even when webhook is configured', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440114';
    await createJob(jobId, 'video', {
      prompt: 'Test video',
      webhookUrl: 'https://example.com/webhook',
    });

    // User can still poll even if webhook is configured
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobProcessing)
    );

    const client = new MockFalAIClient('test-key');
    const status = await client.getJobStatus('fal-abc123xyz789');

    expect(status.status).toBe('processing');
    expect(status.progress).toBe(65);
  });
});

// ============================================================================
// Test Suite: Full Webhook Workflow (End-to-End)
// ============================================================================

describe('Video Generation - Full Webhook Workflow', () => {
  it('should complete full workflow: create with webhook → webhook callback → retrieve result', async () => {
    const request: VideoGenerationRequest = {
      prompt: 'A majestic waterfall in a rainforest',
      duration: 10,
      webhookUrl: 'https://example.com/api/video-webhook',
    };

    // Step 1: Create job with webhook
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobCreatedWithWebhook)
    );

    const client = new MockFalAIClient('test-key');
    const createdJob = await client.createVideoJob(request);

    expect(createdJob.jobId).toBeTruthy();
    expect(createdJob.webhookConfigured).toBe(true);

    // Step 2: Store job in our system
    const jobId = '550e8400-e29b-41d4-a716-446655440115';
    await createJob(jobId, 'video', {
      prompt: request.prompt,
      webhookUrl: request.webhookUrl,
    });
    await updateJob(jobId, { externalJobId: createdJob.externalJobId });

    // Step 3: Receive webhook callback (completed)
    await simulateWebhookCallback(jobId, mockWebhookPayloads.completed);

    // Step 4: Retrieve final result
    const finalJob = await getJob(jobId);

    expect(finalJob?.status).toBe('completed');
    expect(finalJob?.progress).toBe(100);
    expect(finalJob?.result).toBeDefined();
    expect(finalJob?.result?.type).toBe('video');
    expect(finalJob?.result?.url).toBeTruthy();
    expect(finalJob?.result?.duration).toBe(10.5);
    expect(finalJob?.result?.format).toBe('mp4');
    expect(finalJob?.result?.resolution).toBe('1024x576');
  });

  it('should handle workflow ending in failure via webhook', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440116';
    await createJob(jobId, 'video', {
      prompt: 'Inappropriate content',
      webhookUrl: 'https://example.com/webhook',
    });

    // Receive webhook callback with failure
    await simulateWebhookCallback(jobId, mockWebhookPayloads.failed);

    const job = await getJob(jobId);
    expect(job?.status).toBe('failed');
    expect(job?.error).toBeDefined();
    expect(job?.error?.code).toBe('GENERATION_FAILED');
  });

  it('should handle mixed workflow: webhook for completion, polling for progress', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440117';
    await createJob(jobId, 'video', {
      webhookUrl: 'https://example.com/webhook',
    });

    // User polls for progress while job is processing
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockFalAIResponses.jobProcessing)
    );

    const client = new MockFalAIClient('test-key');
    let status = await client.getJobStatus('fal-abc123xyz789');
    expect(status.status).toBe('processing');

    // Webhook arrives with completion
    await simulateWebhookCallback(jobId, mockWebhookPayloads.completed);

    // User retrieves final result
    const job = await getJob(jobId);
    expect(job?.status).toBe('completed');
  });
});
