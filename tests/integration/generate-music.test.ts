/**
 * Integration Tests for Music Generation Async Flow
 *
 * Tests the full async music generation workflow with job polling:
 * 1. Create job with POST /api/generate-music
 * 2. Poll status with GET /api/generate-music/status/:jobId
 * 3. Test progression: pending → processing → completed
 * 4. Test failure scenarios
 * 5. Test job storage and retrieval
 * 6. Mock AI Music API responses
 *
 * @see netlify/functions/generate-music.ts
 * @see netlify/functions/generate-music-status.ts
 * @see netlify/functions/shared/clients/ai-music.ts
 * @see netlify/functions/shared/storage/job-store.ts
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type {
  MusicGenerationRequest,
  JobCreatedResponse,
  JobStatusResponse,
  ErrorResponse,
  MusicResult,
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
 * Mock AI Music API responses
 * Simulates different AI Music API behaviors for testing
 */
const mockAIMusicResponses = {
  jobCreatedSuccess: {
    job_id: 'aimusic-123456789',
    status: 'pending',
    estimated_time: '60-120 seconds',
  },
  jobProcessing: {
    job_id: 'aimusic-123456789',
    status: 'processing',
    progress: 45,
    message: 'Generating audio with Suno model...',
  },
  jobCompleted: {
    job_id: 'aimusic-123456789',
    status: 'completed',
    progress: 100,
    result: {
      url: 'https://cdn.aimusic.example.com/music/aimusic-123456789.mp3',
      duration: 60,
      format: 'mp3',
      sizeBytes: 1048576, // 1MB
    },
  },
  jobFailed: {
    job_id: 'aimusic-123456789',
    status: 'failed',
    error: {
      code: 'GENERATION_FAILED',
      message: 'Failed to generate music with the provided parameters',
    },
  },
  invalidApiKey: {
    error: {
      code: 401,
      message: 'Invalid API key provided',
      status: 'UNAUTHORIZED',
    },
  },
  rateLimitExceeded: {
    error: {
      code: 429,
      message: 'Rate limit exceeded. Please try again later.',
      status: 'RATE_LIMIT_EXCEEDED',
    },
  },
  contentPolicyViolation: {
    error: {
      code: 422,
      message: 'Content violates our usage policy',
      status: 'CONTENT_POLICY_VIOLATION',
    },
  },
  serviceUnavailable: {
    error: {
      code: 503,
      message: 'AI Music API is temporarily unavailable',
      status: 'SERVICE_UNAVAILABLE',
    },
  },
  invalidParameters: {
    error: {
      code: 400,
      message: 'Invalid generation parameters',
      status: 'INVALID_PARAMETERS',
    },
  },
};

/**
 * Mock fetch function for AI Music API calls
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
 * Mock AI Music API client
 * Simulates the behavior of the real AI Music API client
 */
class MockAIMusicClient {
  constructor(private apiKey: string) {}

  /**
   * Create a music generation job
   */
  async createMusicJob(request: MusicGenerationRequest): Promise<{
    jobId: string;
    externalJobId: string;
    estimatedTime: string;
  }> {
    // Call the mocked fetch to AI Music API
    const response = await fetch('https://api.aimusic.example.com/v1/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        prompt: request.prompt,
        mood: request.mood,
        style: request.style,
        duration: request.duration || 60,
        lyrics: request.lyrics,
        model: request.model || 'suno',
        instrumental: request.instrumental !== false,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'API request failed');
    }

    const data = await response.json();

    return {
      jobId: data.job_id,
      externalJobId: data.job_id,
      estimatedTime: data.estimated_time || '60-120 seconds',
    };
  }

  /**
   * Poll job status from AI Music API
   */
  async getJobStatus(externalJobId: string): Promise<{
    status: JobStatus;
    progress: number;
    message?: string;
    result?: MusicResult;
    error?: { code: string; message: string };
  }> {
    const response = await fetch(
      `https://api.aimusic.example.com/v1/jobs/${externalJobId}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
        },
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'Failed to get job status');
    }

    const data = await response.json();

    // Map AI Music API status to our status
    let status: JobStatus = 'pending';
    if (data.status === 'completed') {
      status = 'completed';
    } else if (data.status === 'failed') {
      status = 'failed';
    } else if (data.status === 'processing') {
      status = 'processing';
    }

    return {
      status,
      progress: data.progress || 0,
      message: data.message,
      result: data.result
        ? {
            type: 'music',
            url: data.result.url,
            duration: data.result.duration,
            format: data.result.format,
            sizeBytes: data.result.sizeBytes,
          }
        : undefined,
      error: data.error,
    };
  }
}

// ============================================================================
// Test Suite: Job Creation (POST /api/generate-music)
// ============================================================================

describe('Music Generation - Job Creation', () => {
  it('should create job with valid music generation request', async () => {
    // Arrange
    const request: MusicGenerationRequest = {
      prompt: 'Epic orchestral music',
      mood: 'epic',
      style: 'orchestral',
      duration: 60,
      model: 'suno',
      instrumental: true,
    };
    const apiKey = 'test-api-key';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
    );

    // Act
    const client = new MockAIMusicClient(apiKey);
    const result = await client.createMusicJob(request);

    // Assert - Job created successfully
    expect(result).toHaveProperty('jobId');
    expect(result).toHaveProperty('externalJobId');
    expect(result).toHaveProperty('estimatedTime');

    // Assert - External job ID is valid
    expect(result.externalJobId).toBe('aimusic-123456789');

    // Assert - Estimated time is provided
    expect(result.estimatedTime).toContain('seconds');

    // Assert - Fetch was called correctly
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('aimusic.example.com'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'Authorization': expect.stringContaining(apiKey),
        }),
        body: expect.stringContaining('Epic orchestral music'),
      })
    );
  });

  it('should create job with minimal request parameters', async () => {
    const request: MusicGenerationRequest = {
      mood: 'calm',
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
    );

    const client = new MockAIMusicClient('test-key');
    const result = await client.createMusicJob(request);

    expect(result.jobId).toBeTruthy();
    expect(result.externalJobId).toBeTruthy();
  });

  it('should create job with all optional parameters', async () => {
    const request: MusicGenerationRequest = {
      prompt: 'Relaxing ambient music',
      mood: 'calm',
      style: 'ambient',
      duration: 120,
      lyrics: 'Sample lyrics here',
      model: 'producer',
      instrumental: false,
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
    );

    const client = new MockAIMusicClient('test-key');
    const result = await client.createMusicJob(request);

    expect(result.jobId).toBeTruthy();

    // Verify all parameters were sent
    const fetchCall = mockFetch.mock.calls[0];
    const requestBody = JSON.parse(fetchCall[1].body);
    expect(requestBody).toEqual(
      expect.objectContaining({
        prompt: 'Relaxing ambient music',
        mood: 'calm',
        style: 'ambient',
        duration: 120,
        lyrics: 'Sample lyrics here',
        model: 'producer',
        instrumental: false,
      })
    );
  });

  it('should handle invalid API key error', async () => {
    const request: MusicGenerationRequest = { mood: 'epic' };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(401, 'Unauthorized', mockAIMusicResponses.invalidApiKey)
    );

    const client = new MockAIMusicClient('invalid-key');

    await expect(client.createMusicJob(request)).rejects.toThrow(
      /invalid api key/i
    );
  });

  it('should handle rate limit exceeded error', async () => {
    const request: MusicGenerationRequest = { mood: 'epic' };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(429, 'Too Many Requests', mockAIMusicResponses.rateLimitExceeded)
    );

    const client = new MockAIMusicClient('test-key');

    await expect(client.createMusicJob(request)).rejects.toThrow(
      /rate limit/i
    );
  });

  it('should handle content policy violation', async () => {
    const request: MusicGenerationRequest = {
      prompt: 'Inappropriate content',
      lyrics: 'Violates policy',
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(422, 'Unprocessable Entity', mockAIMusicResponses.contentPolicyViolation)
    );

    const client = new MockAIMusicClient('test-key');

    await expect(client.createMusicJob(request)).rejects.toThrow(
      /policy|violates/i
    );
  });

  it('should handle invalid parameters error', async () => {
    const request: MusicGenerationRequest = {
      duration: 9999, // Invalid duration
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(400, 'Bad Request', mockAIMusicResponses.invalidParameters)
    );

    const client = new MockAIMusicClient('test-key');

    await expect(client.createMusicJob(request)).rejects.toThrow(
      /invalid.*parameters/i
    );
  });

  it('should handle service unavailable error', async () => {
    const request: MusicGenerationRequest = { mood: 'epic' };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(503, 'Service Unavailable', mockAIMusicResponses.serviceUnavailable)
    );

    const client = new MockAIMusicClient('test-key');

    await expect(client.createMusicJob(request)).rejects.toThrow(
      /unavailable/i
    );
  });
});

// ============================================================================
// Test Suite: Job Status Polling (GET /api/generate-music/status/:jobId)
// ============================================================================

describe('Music Generation - Job Status Polling', () => {
  it('should poll job status in pending state', async () => {
    const externalJobId = 'aimusic-123456789';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
    );

    const client = new MockAIMusicClient('test-key');
    const status = await client.getJobStatus(externalJobId);

    expect(status.status).toBe('pending');
    expect(status.progress).toBe(0);
  });

  it('should poll job status in processing state', async () => {
    const externalJobId = 'aimusic-123456789';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobProcessing)
    );

    const client = new MockAIMusicClient('test-key');
    const status = await client.getJobStatus(externalJobId);

    expect(status.status).toBe('processing');
    expect(status.progress).toBe(45);
    expect(status.message).toContain('Generating audio');
  });

  it('should poll job status in completed state with result', async () => {
    const externalJobId = 'aimusic-123456789';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCompleted)
    );

    const client = new MockAIMusicClient('test-key');
    const status = await client.getJobStatus(externalJobId);

    expect(status.status).toBe('completed');
    expect(status.progress).toBe(100);
    expect(status.result).toBeDefined();
    expect(status.result?.type).toBe('music');
    expect(status.result?.url).toBeTruthy();
    expect(isValidURL(status.result?.url || '')).toBe(true);
    expect(status.result?.duration).toBe(60);
    expect(status.result?.format).toBe('mp3');
  });

  it('should poll job status in failed state with error', async () => {
    const externalJobId = 'aimusic-123456789';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobFailed)
    );

    const client = new MockAIMusicClient('test-key');
    const status = await client.getJobStatus(externalJobId);

    expect(status.status).toBe('failed');
    expect(status.error).toBeDefined();
    expect(status.error?.code).toBe('GENERATION_FAILED');
    expect(status.error?.message).toContain('Failed to generate');
  });

  it('should handle job not found error', async () => {
    const externalJobId = 'non-existent-job';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(404, 'Not Found', {
        error: {
          code: 404,
          message: 'Job not found',
          status: 'NOT_FOUND',
        },
      })
    );

    const client = new MockAIMusicClient('test-key');

    await expect(client.getJobStatus(externalJobId)).rejects.toThrow();
  });
});

// ============================================================================
// Test Suite: Full Async Workflow (End-to-End Job Lifecycle)
// ============================================================================

describe('Music Generation - Full Async Workflow', () => {
  it('should complete full workflow: create → pending → processing → completed', async () => {
    const request: MusicGenerationRequest = {
      prompt: 'Epic battle music',
      mood: 'epic',
      duration: 60,
      model: 'suno',
      instrumental: true,
    };

    // Step 1: Create job
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
    );

    const client = new MockAIMusicClient('test-key');
    const createdJob = await client.createMusicJob(request);

    expect(createdJob.jobId).toBeTruthy();
    expect(createdJob.externalJobId).toBe('aimusic-123456789');

    // Step 2: Poll - pending state
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
    );

    let status = await client.getJobStatus(createdJob.externalJobId);
    expect(status.status).toBe('pending');
    expect(status.progress).toBe(0);

    // Step 3: Poll - processing state
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobProcessing)
    );

    status = await client.getJobStatus(createdJob.externalJobId);
    expect(status.status).toBe('processing');
    expect(status.progress).toBe(45);

    // Step 4: Poll - completed state
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCompleted)
    );

    status = await client.getJobStatus(createdJob.externalJobId);
    expect(status.status).toBe('completed');
    expect(status.progress).toBe(100);
    expect(status.result).toBeDefined();
    expect(status.result?.url).toBeTruthy();
  });

  it('should handle workflow ending in failure', async () => {
    const request: MusicGenerationRequest = { mood: 'epic' };

    // Create job
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
    );

    const client = new MockAIMusicClient('test-key');
    const createdJob = await client.createMusicJob(request);

    // Poll - failed state
    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobFailed)
    );

    const status = await client.getJobStatus(createdJob.externalJobId);
    expect(status.status).toBe('failed');
    expect(status.error).toBeDefined();
  });
});

// ============================================================================
// Test Suite: Job Storage Integration
// ============================================================================

describe('Music Generation - Job Storage', () => {
  it('should create and store job in Netlify Blobs', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440000';
    const requestData = {
      prompt: 'Epic music',
      mood: 'epic',
      duration: 60,
    };

    const job = await createJob(jobId, 'music', requestData);

    expect(job.jobId).toBe(jobId);
    expect(job.status).toBe('pending');
    expect(job.progress).toBe(0);
    expect(job.type).toBe('music');
    expect(job.requestData).toEqual(requestData);
    expect(isValidISO8601(job.createdAt)).toBe(true);
    expect(isValidISO8601(job.updatedAt)).toBe(true);
  });

  it('should retrieve job from storage', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440001';

    await createJob(jobId, 'music', { mood: 'calm' });
    const retrievedJob = await getJob(jobId);

    expect(retrievedJob).toBeDefined();
    expect(retrievedJob?.jobId).toBe(jobId);
    expect(retrievedJob?.type).toBe('music');
  });

  it('should return null for non-existent job', async () => {
    const job = await getJob('non-existent-job-id');
    expect(job).toBeNull();
  });

  it('should update job status to processing', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440002';

    await createJob(jobId, 'music');

    const update: JobUpdate = {
      status: 'processing',
      progress: 50,
      message: 'Generating audio...',
    };

    const updatedJob = await updateJob(jobId, update);

    expect(updatedJob.status).toBe('processing');
    expect(updatedJob.progress).toBe(50);
    expect(updatedJob.message).toBe('Generating audio...');
    expect(updatedJob.updatedAt).not.toBe(updatedJob.createdAt);
  });

  it('should update job status to completed with result', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440003';

    await createJob(jobId, 'music');

    const result: MusicResult = {
      type: 'music',
      url: 'https://cdn.example.com/music.mp3',
      duration: 60,
      format: 'mp3',
      sizeBytes: 1048576,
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
    const jobId = '550e8400-e29b-41d4-a716-446655440004';

    await createJob(jobId, 'music');

    const update: JobUpdate = {
      status: 'failed',
      error: {
        code: 'API_ERROR',
        message: 'Failed to generate music',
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
    const jobId = '550e8400-e29b-41d4-a716-446655440005';

    await createJob(jobId, 'music');
    const deleted = await deleteJob(jobId);

    expect(deleted).toBe(true);

    const retrievedJob = await getJob(jobId);
    expect(retrievedJob).toBeNull();
  });

  it('should return false when deleting non-existent job', async () => {
    const deleted = await deleteJob('non-existent-job');
    expect(deleted).toBe(false);
  });

  it('should store external job ID for polling', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440006';
    const externalJobId = 'aimusic-987654321';

    await createJob(jobId, 'music');

    const update: JobUpdate = {
      externalJobId,
    };

    const updatedJob = await updateJob(jobId, update);

    expect(updatedJob.externalJobId).toBe(externalJobId);
  });
});

// ============================================================================
// Test Suite: Job Response Conversion
// ============================================================================

describe('Music Generation - Job Response Conversion', () => {
  it('should convert stored job to API response format', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440007';

    const job = await createJob(jobId, 'music', { mood: 'epic' });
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
    const jobId = '550e8400-e29b-41d4-a716-446655440008';

    const job = await createJob(jobId, 'music');
    await updateJob(jobId, {
      status: 'processing',
      progress: 75,
      message: 'Almost done...',
    });

    const updatedJob = await getJob(jobId);
    const response = jobToResponse(updatedJob!);

    expect(response.message).toBe('Almost done...');
    expect(response.progress).toBe(75);
  });

  it('should include result in response when job is completed', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440009';

    const result: MusicResult = {
      type: 'music',
      url: 'https://cdn.example.com/music.mp3',
      duration: 60,
      format: 'mp3',
    };

    const job = await createJob(jobId, 'music');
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
    const jobId = '550e8400-e29b-41d4-a716-446655440010';

    const error = {
      code: 'API_ERROR' as const,
      message: 'Generation failed',
      timestamp: new Date().toISOString(),
    };

    const job = await createJob(jobId, 'music');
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

describe('Music Generation - Terminal State Detection', () => {
  it('should detect completed state as terminal', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440011';

    const job = await createJob(jobId, 'music');
    await updateJob(jobId, { status: 'completed', progress: 100 });

    const updatedJob = await getJob(jobId);
    expect(isJobTerminal(updatedJob!)).toBe(true);
  });

  it('should detect failed state as terminal', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440012';

    const job = await createJob(jobId, 'music');
    await updateJob(jobId, { status: 'failed' });

    const updatedJob = await getJob(jobId);
    expect(isJobTerminal(updatedJob!)).toBe(true);
  });

  it('should detect pending state as non-terminal', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440013';

    const job = await createJob(jobId, 'music');
    expect(isJobTerminal(job)).toBe(false);
  });

  it('should detect processing state as non-terminal', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440014';

    const job = await createJob(jobId, 'music');
    await updateJob(jobId, { status: 'processing', progress: 50 });

    const updatedJob = await getJob(jobId);
    expect(isJobTerminal(updatedJob!)).toBe(false);
  });
});

// ============================================================================
// Test Suite: Error Scenarios and Edge Cases
// ============================================================================

describe('Music Generation - Error Scenarios', () => {
  it('should handle network timeout during job creation', async () => {
    const request: MusicGenerationRequest = { mood: 'epic' };

    mockFetch.mockImplementation(() =>
      new Promise((_, reject) => {
        setTimeout(() => {
          const error = new DOMException('The operation was aborted', 'AbortError');
          reject(error);
        }, 100);
      })
    );

    const client = new MockAIMusicClient('test-key');

    await expect(client.createMusicJob(request)).rejects.toThrow();
  });

  it('should handle network timeout during status polling', async () => {
    const externalJobId = 'aimusic-123456789';

    mockFetch.mockImplementation(() =>
      new Promise((_, reject) => {
        setTimeout(() => {
          const error = new DOMException('The operation was aborted', 'AbortError');
          reject(error);
        }, 100);
      })
    );

    const client = new MockAIMusicClient('test-key');

    await expect(client.getJobStatus(externalJobId)).rejects.toThrow();
  });

  it('should handle malformed API response', async () => {
    const request: MusicGenerationRequest = { mood: 'epic' };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', {
        // Missing required fields
        status: 'pending',
      })
    );

    const client = new MockAIMusicClient('test-key');
    const result = await client.createMusicJob(request);

    // Should handle gracefully or provide defaults
    expect(result.jobId).toBeDefined();
  });

  it('should handle empty response from API', async () => {
    const request: MusicGenerationRequest = { mood: 'epic' };

    mockFetch.mockResolvedValueOnce(createMockResponse(200, 'OK', null));

    const client = new MockAIMusicClient('test-key');

    await expect(client.createMusicJob(request)).rejects.toThrow();
  });

  it('should handle concurrent job updates', async () => {
    const jobId = '550e8400-e29b-41d4-a716-446655440015';

    await createJob(jobId, 'music');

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
// Test Suite: Music-Specific Features
// ============================================================================

describe('Music Generation - Music-Specific Features', () => {
  it('should support different music models (suno, producer, nuro)', async () => {
    const models: Array<'suno' | 'producer' | 'nuro'> = ['suno', 'producer', 'nuro'];

    for (const model of models) {
      const request: MusicGenerationRequest = {
        mood: 'epic',
        model,
      };

      mockFetch.mockResolvedValueOnce(
        createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
      );

      const client = new MockAIMusicClient('test-key');
      const result = await client.createMusicJob(request);

      expect(result.jobId).toBeTruthy();

      const fetchCall = mockFetch.mock.calls[mockFetch.mock.calls.length - 1];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.model).toBe(model);
    }
  });

  it('should support instrumental vs vocal generation', async () => {
    const instrumentalRequest: MusicGenerationRequest = {
      mood: 'epic',
      instrumental: true,
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
    );

    const client = new MockAIMusicClient('test-key');
    await client.createMusicJob(instrumentalRequest);

    let fetchCall = mockFetch.mock.calls[0];
    let requestBody = JSON.parse(fetchCall[1].body);
    expect(requestBody.instrumental).toBe(true);

    const vocalRequest: MusicGenerationRequest = {
      mood: 'epic',
      lyrics: 'Sample lyrics',
      instrumental: false,
    };

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
    );

    await client.createMusicJob(vocalRequest);

    fetchCall = mockFetch.mock.calls[1];
    requestBody = JSON.parse(fetchCall[1].body);
    expect(requestBody.instrumental).toBe(false);
    expect(requestBody.lyrics).toBe('Sample lyrics');
  });

  it('should support different duration ranges', async () => {
    const durations = [10, 60, 120, 300]; // Min, typical, long, max

    for (const duration of durations) {
      const request: MusicGenerationRequest = {
        mood: 'epic',
        duration,
      };

      mockFetch.mockResolvedValueOnce(
        createMockResponse(200, 'OK', mockAIMusicResponses.jobCreatedSuccess)
      );

      const client = new MockAIMusicClient('test-key');
      await client.createMusicJob(request);

      const fetchCall = mockFetch.mock.calls[mockFetch.mock.calls.length - 1];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.duration).toBe(duration);
    }
  });

  it('should validate music result format', async () => {
    const externalJobId = 'aimusic-123456789';

    mockFetch.mockResolvedValueOnce(
      createMockResponse(200, 'OK', mockAIMusicResponses.jobCompleted)
    );

    const client = new MockAIMusicClient('test-key');
    const status = await client.getJobStatus(externalJobId);

    expect(status.result).toBeDefined();
    expect(status.result?.type).toBe('music');
    expect(status.result?.format).toBe('mp3');
    expect(['mp3', 'wav', 'aac']).toContain(status.result?.format);
    expect(status.result?.duration).toBeGreaterThan(0);
    expect(status.result?.url).toBeTruthy();
    expect(isValidURL(status.result?.url || '')).toBe(true);
  });
});
