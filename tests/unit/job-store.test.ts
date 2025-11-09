/**
 * Unit Tests for Job Storage (Netlify Blobs)
 *
 * Tests job storage operations using Netlify Blobs:
 * - createJob with various job types
 * - getJob retrieval and null handling for missing jobs
 * - updateJob with partial updates
 * - deleteJob cleanup
 * - TTL handling
 * - Error scenarios
 * - Helper functions (jobToResponse, isJobTerminal, listAllJobs)
 *
 * @see netlify/functions/shared/storage/job-store.ts
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Mock } from 'vitest';
import {
  createJob,
  getJob,
  updateJob,
  deleteJob,
  jobToResponse,
  isJobTerminal,
  listAllJobs,
  JOBS_STORE_NAME,
  JOB_TTL_SECONDS,
  JOB_KEY_PREFIX,
  type StoredJob,
  type JobUpdate,
} from '@shared/storage/job-store';
import type { JobStatus, GenerationResult, ErrorDetails } from '@shared/types';

// ============================================================================
// Mock Setup
// ============================================================================

// Mock the entire @netlify/blobs module
vi.mock('@netlify/blobs', () => {
  const mockStore = {
    setJSON: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
    list: vi.fn(),
  };

  return {
    getStore: vi.fn(() => mockStore),
  };
});

// Import mocked module to access mock instances
import { getStore } from '@netlify/blobs';

// Type assertion for the mocked store
const getMockStore = () => {
  const store = (getStore as Mock)();
  return {
    setJSON: store.setJSON as Mock,
    get: store.get as Mock,
    delete: store.delete as Mock,
    list: store.list as Mock,
  };
};

// ============================================================================
// Test Utilities
// ============================================================================

/**
 * Creates a mock StoredJob object for testing
 */
function createMockJob(
  jobId: string,
  type: 'music' | 'video',
  overrides?: Partial<StoredJob>
): StoredJob {
  return {
    jobId,
    status: 'pending',
    progress: 0,
    type,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/**
 * Generates a job key for testing
 */
function getJobKey(jobId: string): string {
  return `${JOB_KEY_PREFIX}${jobId}`;
}

// ============================================================================
// Constants Tests
// ============================================================================

describe('Constants', () => {
  it('should export JOBS_STORE_NAME constant', () => {
    expect(JOBS_STORE_NAME).toBe('ai-media-jobs');
  });

  it('should export JOB_TTL_SECONDS constant', () => {
    expect(JOB_TTL_SECONDS).toBe(86400); // 24 hours in seconds
  });

  it('should export JOB_KEY_PREFIX constant', () => {
    expect(JOB_KEY_PREFIX).toBe('job:');
  });
});

// ============================================================================
// createJob Tests
// ============================================================================

describe('createJob', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should create a music job successfully', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockResolvedValue(undefined);

    const jobId = '550e8400-e29b-41d4-a716-446655440000';
    const requestData = { prompt: 'epic orchestral', duration: 60 };

    const job = await createJob(jobId, 'music', requestData);

    expect(job.jobId).toBe(jobId);
    expect(job.status).toBe('pending');
    expect(job.progress).toBe(0);
    expect(job.type).toBe('music');
    expect(job.requestData).toEqual(requestData);
    expect(job.createdAt).toBeDefined();
    expect(job.updatedAt).toBeDefined();
  });

  it('should create a video job successfully', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockResolvedValue(undefined);

    const jobId = '550e8400-e29b-41d4-a716-446655440001';
    const requestData = { prompt: 'flying eagle', duration: 10 };

    const job = await createJob(jobId, 'video', requestData);

    expect(job.jobId).toBe(jobId);
    expect(job.type).toBe('video');
    expect(job.requestData).toEqual(requestData);
  });

  it('should create a job without request data', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockResolvedValue(undefined);

    const jobId = '550e8400-e29b-41d4-a716-446655440002';

    const job = await createJob(jobId, 'music');

    expect(job.jobId).toBe(jobId);
    expect(job.requestData).toBeUndefined();
  });

  it('should call setJSON with correct parameters', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockResolvedValue(undefined);

    const jobId = '550e8400-e29b-41d4-a716-446655440003';
    const requestData = { prompt: 'test' };

    await createJob(jobId, 'music', requestData);

    expect(mockStore.setJSON).toHaveBeenCalledWith(
      getJobKey(jobId),
      expect.objectContaining({
        jobId,
        status: 'pending',
        progress: 0,
        type: 'music',
        requestData,
      }),
      expect.objectContaining({
        metadata: expect.objectContaining({
          ttl: JOB_TTL_SECONDS.toString(),
          type: 'music',
        }),
      })
    );
  });

  it('should set TTL metadata correctly', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockResolvedValue(undefined);

    const jobId = '550e8400-e29b-41d4-a716-446655440004';

    await createJob(jobId, 'video');

    const callArgs = mockStore.setJSON.mock.calls[0];
    const metadata = callArgs[2].metadata;

    expect(metadata.ttl).toBe(JOB_TTL_SECONDS.toString());
    expect(metadata.type).toBe('video');
    expect(metadata.createdAt).toBeDefined();
  });

  it('should include timestamps in ISO 8601 format', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockResolvedValue(undefined);

    const jobId = '550e8400-e29b-41d4-a716-446655440005';

    const job = await createJob(jobId, 'music');

    const iso8601Pattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
    expect(iso8601Pattern.test(job.createdAt)).toBe(true);
    expect(iso8601Pattern.test(job.updatedAt)).toBe(true);
  });

  it('should have createdAt equal to updatedAt on creation', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockResolvedValue(undefined);

    const jobId = '550e8400-e29b-41d4-a716-446655440006';

    const job = await createJob(jobId, 'music');

    expect(job.createdAt).toBe(job.updatedAt);
  });

  it('should throw error if setJSON fails', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockRejectedValue(new Error('Storage failure'));

    const jobId = '550e8400-e29b-41d4-a716-446655440007';

    await expect(createJob(jobId, 'music')).rejects.toThrow('Storage error');
    await expect(createJob(jobId, 'music')).rejects.toThrow('Failed to create job');
  });

  it('should handle storage errors gracefully', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockRejectedValue(new Error('Network error'));

    const jobId = '550e8400-e29b-41d4-a716-446655440008';

    await expect(createJob(jobId, 'video')).rejects.toThrow();
  });

  it('should use correct blob store key format', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockResolvedValue(undefined);

    const jobId = '550e8400-e29b-41d4-a716-446655440009';

    await createJob(jobId, 'music');

    expect(mockStore.setJSON).toHaveBeenCalledWith(
      `job:${jobId}`,
      expect.any(Object),
      expect.any(Object)
    );
  });
});

// ============================================================================
// getJob Tests
// ============================================================================

describe('getJob', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should retrieve an existing job', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440010';
    const mockJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(mockJob);

    const job = await getJob(jobId);

    expect(job).toEqual(mockJob);
    expect(mockStore.get).toHaveBeenCalledWith(getJobKey(jobId), { type: 'json' });
  });

  it('should return null for missing job', async () => {
    const mockStore = getMockStore();
    mockStore.get.mockResolvedValue(null);

    const jobId = '550e8400-e29b-41d4-a716-446655440011';

    const job = await getJob(jobId);

    expect(job).toBeNull();
  });

  it('should return null for expired job', async () => {
    const mockStore = getMockStore();
    mockStore.get.mockResolvedValue(null); // Expired jobs return null

    const jobId = '550e8400-e29b-41d4-a716-446655440012';

    const job = await getJob(jobId);

    expect(job).toBeNull();
  });

  it('should retrieve a job with all fields populated', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440013';

    const musicResult: GenerationResult = {
      type: 'music',
      url: 'https://example.com/music.mp3',
      duration: 60,
      format: 'mp3',
    };

    const mockJob = createMockJob(jobId, 'music', {
      status: 'completed',
      progress: 100,
      message: 'Generation complete',
      result: musicResult,
      externalJobId: 'ext-12345',
    });

    mockStore.get.mockResolvedValue(mockJob);

    const job = await getJob(jobId);

    expect(job?.status).toBe('completed');
    expect(job?.progress).toBe(100);
    expect(job?.message).toBe('Generation complete');
    expect(job?.result).toEqual(musicResult);
    expect(job?.externalJobId).toBe('ext-12345');
  });

  it('should retrieve a failed job with error details', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440014';

    const errorDetails: ErrorDetails = {
      code: 'API_ERROR',
      message: 'External API failed',
      timestamp: '2025-01-01T00:00:00.000Z',
    };

    const mockJob = createMockJob(jobId, 'video', {
      status: 'failed',
      progress: 50,
      error: errorDetails,
    });

    mockStore.get.mockResolvedValue(mockJob);

    const job = await getJob(jobId);

    expect(job?.status).toBe('failed');
    expect(job?.error).toEqual(errorDetails);
  });

  it('should use correct blob store key format', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440015';

    mockStore.get.mockResolvedValue(null);

    await getJob(jobId);

    expect(mockStore.get).toHaveBeenCalledWith(`job:${jobId}`, { type: 'json' });
  });

  it('should throw error if get operation fails', async () => {
    const mockStore = getMockStore();
    mockStore.get.mockRejectedValue(new Error('Storage failure'));

    const jobId = '550e8400-e29b-41d4-a716-446655440016';

    await expect(getJob(jobId)).rejects.toThrow('Storage error');
    await expect(getJob(jobId)).rejects.toThrow('Failed to retrieve job');
  });

  it('should handle network errors gracefully', async () => {
    const mockStore = getMockStore();
    mockStore.get.mockRejectedValue(new Error('Network timeout'));

    const jobId = '550e8400-e29b-41d4-a716-446655440017';

    await expect(getJob(jobId)).rejects.toThrow();
  });
});

// ============================================================================
// updateJob Tests
// ============================================================================

describe('updateJob', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should update job status and progress', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440018';
    const existingJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    const updates: JobUpdate = {
      status: 'processing',
      progress: 50,
    };

    const updatedJob = await updateJob(jobId, updates);

    expect(updatedJob.status).toBe('processing');
    expect(updatedJob.progress).toBe(50);
  });

  it('should update job with message', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440019';
    const existingJob = createMockJob(jobId, 'video');

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    const updates: JobUpdate = {
      status: 'processing',
      progress: 25,
      message: 'Generating video frames...',
    };

    const updatedJob = await updateJob(jobId, updates);

    expect(updatedJob.message).toBe('Generating video frames...');
  });

  it('should update job with result when completed', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440020';
    const existingJob = createMockJob(jobId, 'music', { status: 'processing', progress: 90 });

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    const result: GenerationResult = {
      type: 'music',
      url: 'https://cdn.example.com/music.mp3',
      duration: 60,
      format: 'mp3',
      sizeBytes: 1024000,
    };

    const updates: JobUpdate = {
      status: 'completed',
      progress: 100,
      result,
    };

    const updatedJob = await updateJob(jobId, updates);

    expect(updatedJob.status).toBe('completed');
    expect(updatedJob.progress).toBe(100);
    expect(updatedJob.result).toEqual(result);
  });

  it('should update job with error when failed', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440021';
    const existingJob = createMockJob(jobId, 'video', { status: 'processing', progress: 30 });

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    const error: ErrorDetails = {
      code: 'API_ERROR',
      message: 'External API request failed',
      timestamp: '2025-01-01T00:00:00.000Z',
      retryable: true,
    };

    const updates: JobUpdate = {
      status: 'failed',
      error,
    };

    const updatedJob = await updateJob(jobId, updates);

    expect(updatedJob.status).toBe('failed');
    expect(updatedJob.error).toEqual(error);
  });

  it('should update externalJobId', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440022';
    const existingJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    const updates: JobUpdate = {
      externalJobId: 'ext-abc-123',
    };

    const updatedJob = await updateJob(jobId, updates);

    expect(updatedJob.externalJobId).toBe('ext-abc-123');
  });

  it('should preserve unchanged fields', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440023';
    const existingJob = createMockJob(jobId, 'video', {
      requestData: { prompt: 'original prompt' },
      externalJobId: 'ext-original',
    });

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    const updates: JobUpdate = {
      progress: 75,
    };

    const updatedJob = await updateJob(jobId, updates);

    expect(updatedJob.requestData).toEqual({ prompt: 'original prompt' });
    expect(updatedJob.externalJobId).toBe('ext-original');
    expect(updatedJob.type).toBe('video');
  });

  it('should update the updatedAt timestamp', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440024';
    const existingJob = createMockJob(jobId, 'music', {
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    });

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    const updates: JobUpdate = { progress: 50 };

    const updatedJob = await updateJob(jobId, updates);

    expect(updatedJob.updatedAt).not.toBe(existingJob.updatedAt);
    expect(new Date(updatedJob.updatedAt).getTime()).toBeGreaterThan(
      new Date(existingJob.updatedAt).getTime()
    );
  });

  it('should not update the createdAt timestamp', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440025';
    const existingJob = createMockJob(jobId, 'music', {
      createdAt: '2025-01-01T00:00:00.000Z',
    });

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    const updates: JobUpdate = { progress: 50 };

    const updatedJob = await updateJob(jobId, updates);

    expect(updatedJob.createdAt).toBe(existingJob.createdAt);
  });

  it('should reset TTL when updating', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440026';
    const existingJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    await updateJob(jobId, { progress: 50 });

    const callArgs = mockStore.setJSON.mock.calls[0];
    const metadata = callArgs[2].metadata;

    expect(metadata.ttl).toBe(JOB_TTL_SECONDS.toString());
  });

  it('should throw error if job not found', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440027';

    mockStore.get.mockResolvedValue(null);

    const updates: JobUpdate = { progress: 50 };

    await expect(updateJob(jobId, updates)).rejects.toThrow('Job not found');
  });

  it('should throw storage error if setJSON fails', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440028';
    const existingJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockRejectedValue(new Error('Storage failure'));

    const updates: JobUpdate = { progress: 50 };

    await expect(updateJob(jobId, updates)).rejects.toThrow('Storage error');
  });

  it('should handle partial updates correctly', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440029';
    const existingJob = createMockJob(jobId, 'video', {
      status: 'processing',
      progress: 30,
      message: 'Old message',
    });

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    // Only update message, keep status and progress
    const updates: JobUpdate = {
      message: 'New message',
    };

    const updatedJob = await updateJob(jobId, updates);

    expect(updatedJob.status).toBe('processing');
    expect(updatedJob.progress).toBe(30);
    expect(updatedJob.message).toBe('New message');
  });
});

// ============================================================================
// deleteJob Tests
// ============================================================================

describe('deleteJob', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should delete an existing job', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440030';
    const mockJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(mockJob);
    mockStore.delete.mockResolvedValue(undefined);

    const result = await deleteJob(jobId);

    expect(result).toBe(true);
    expect(mockStore.delete).toHaveBeenCalledWith(getJobKey(jobId));
  });

  it('should return false for non-existent job', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440031';

    mockStore.get.mockResolvedValue(null);

    const result = await deleteJob(jobId);

    expect(result).toBe(false);
    expect(mockStore.delete).not.toHaveBeenCalled();
  });

  it('should check if job exists before deleting', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440032';
    const mockJob = createMockJob(jobId, 'video');

    mockStore.get.mockResolvedValue(mockJob);
    mockStore.delete.mockResolvedValue(undefined);

    await deleteJob(jobId);

    expect(mockStore.get).toHaveBeenCalledWith(getJobKey(jobId), { type: 'json' });
  });

  it('should use correct blob store key format', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440033';
    const mockJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(mockJob);
    mockStore.delete.mockResolvedValue(undefined);

    await deleteJob(jobId);

    expect(mockStore.delete).toHaveBeenCalledWith(`job:${jobId}`);
  });

  it('should throw error if delete operation fails', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440034';
    const mockJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(mockJob);
    mockStore.delete.mockRejectedValue(new Error('Delete failed'));

    await expect(deleteJob(jobId)).rejects.toThrow('Storage error');
    await expect(deleteJob(jobId)).rejects.toThrow('Failed to delete job');
  });

  it('should handle completed job deletion', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440035';
    const mockJob = createMockJob(jobId, 'music', { status: 'completed', progress: 100 });

    mockStore.get.mockResolvedValue(mockJob);
    mockStore.delete.mockResolvedValue(undefined);

    const result = await deleteJob(jobId);

    expect(result).toBe(true);
  });

  it('should handle failed job deletion', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440036';
    const mockJob = createMockJob(jobId, 'video', { status: 'failed' });

    mockStore.get.mockResolvedValue(mockJob);
    mockStore.delete.mockResolvedValue(undefined);

    const result = await deleteJob(jobId);

    expect(result).toBe(true);
  });
});

// ============================================================================
// Helper Functions Tests
// ============================================================================

describe('Helper Functions', () => {
  describe('jobToResponse', () => {
    it('should convert StoredJob to JobStatusResponse', () => {
      const storedJob: StoredJob = createMockJob('550e8400-e29b-41d4-a716-446655440037', 'music', {
        status: 'processing',
        progress: 50,
        message: 'Generating...',
      });

      const response = jobToResponse(storedJob);

      expect(response.jobId).toBe(storedJob.jobId);
      expect(response.status).toBe(storedJob.status);
      expect(response.progress).toBe(storedJob.progress);
      expect(response.message).toBe(storedJob.message);
    });

    it('should exclude internal fields', () => {
      const storedJob: StoredJob = createMockJob('550e8400-e29b-41d4-a716-446655440038', 'music', {
        requestData: { prompt: 'test' },
        externalJobId: 'ext-123',
      });

      const response = jobToResponse(storedJob);

      expect('createdAt' in response).toBe(false);
      expect('updatedAt' in response).toBe(false);
      expect('type' in response).toBe(false);
      expect('requestData' in response).toBe(false);
      expect('externalJobId' in response).toBe(false);
    });

    it('should include result when present', () => {
      const result: GenerationResult = {
        type: 'music',
        url: 'https://example.com/music.mp3',
        duration: 60,
        format: 'mp3',
      };

      const storedJob: StoredJob = createMockJob('550e8400-e29b-41d4-a716-446655440039', 'music', {
        status: 'completed',
        progress: 100,
        result,
      });

      const response = jobToResponse(storedJob);

      expect(response.result).toEqual(result);
    });

    it('should include error when present', () => {
      const error: ErrorDetails = {
        code: 'API_ERROR',
        message: 'Failed',
        timestamp: '2025-01-01T00:00:00.000Z',
      };

      const storedJob: StoredJob = createMockJob('550e8400-e29b-41d4-a716-446655440040', 'video', {
        status: 'failed',
        error,
      });

      const response = jobToResponse(storedJob);

      expect(response.error).toEqual(error);
    });

    it('should not include undefined optional fields', () => {
      const storedJob: StoredJob = createMockJob('550e8400-e29b-41d4-a716-446655440041', 'music', {
        status: 'pending',
        progress: 0,
      });

      const response = jobToResponse(storedJob);

      expect('message' in response && response.message !== undefined).toBe(false);
      expect('result' in response && response.result !== undefined).toBe(false);
      expect('error' in response && response.error !== undefined).toBe(false);
    });
  });

  describe('isJobTerminal', () => {
    it('should return true for completed jobs', () => {
      const job: StoredJob = createMockJob('550e8400-e29b-41d4-a716-446655440042', 'music', {
        status: 'completed',
        progress: 100,
      });

      expect(isJobTerminal(job)).toBe(true);
    });

    it('should return true for failed jobs', () => {
      const job: StoredJob = createMockJob('550e8400-e29b-41d4-a716-446655440043', 'video', {
        status: 'failed',
      });

      expect(isJobTerminal(job)).toBe(true);
    });

    it('should return false for pending jobs', () => {
      const job: StoredJob = createMockJob('550e8400-e29b-41d4-a716-446655440044', 'music', {
        status: 'pending',
        progress: 0,
      });

      expect(isJobTerminal(job)).toBe(false);
    });

    it('should return false for processing jobs', () => {
      const job: StoredJob = createMockJob('550e8400-e29b-41d4-a716-446655440045', 'video', {
        status: 'processing',
        progress: 50,
      });

      expect(isJobTerminal(job)).toBe(false);
    });
  });

  describe('listAllJobs', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('should list all jobs', async () => {
      const mockStore = getMockStore();

      const job1 = createMockJob('550e8400-e29b-41d4-a716-446655440046', 'music');
      const job2 = createMockJob('550e8400-e29b-41d4-a716-446655440047', 'video');

      mockStore.list.mockResolvedValue({
        blobs: [{ key: getJobKey(job1.jobId) }, { key: getJobKey(job2.jobId) }],
      });

      mockStore.get.mockResolvedValueOnce(job1).mockResolvedValueOnce(job2);

      const jobs = await listAllJobs();

      expect(jobs).toHaveLength(2);
      expect(jobs[0]).toEqual(job1);
      expect(jobs[1]).toEqual(job2);
    });

    it('should return empty array when no jobs exist', async () => {
      const mockStore = getMockStore();

      mockStore.list.mockResolvedValue({ blobs: [] });

      const jobs = await listAllJobs();

      expect(jobs).toEqual([]);
    });

    it('should use correct prefix when listing', async () => {
      const mockStore = getMockStore();

      mockStore.list.mockResolvedValue({ blobs: [] });

      await listAllJobs();

      expect(mockStore.list).toHaveBeenCalledWith({ prefix: JOB_KEY_PREFIX });
    });

    it('should handle null job data gracefully', async () => {
      const mockStore = getMockStore();

      const job1 = createMockJob('550e8400-e29b-41d4-a716-446655440048', 'music');

      mockStore.list.mockResolvedValue({
        blobs: [
          { key: getJobKey(job1.jobId) },
          { key: getJobKey('550e8400-e29b-41d4-a716-446655440049') },
        ],
      });

      mockStore.get.mockResolvedValueOnce(job1).mockResolvedValueOnce(null); // Second job is null

      const jobs = await listAllJobs();

      expect(jobs).toHaveLength(1); // Only non-null jobs are included
      expect(jobs[0]).toEqual(job1);
    });

    it('should throw error if list operation fails', async () => {
      const mockStore = getMockStore();

      mockStore.list.mockRejectedValue(new Error('List failed'));

      await expect(listAllJobs()).rejects.toThrow('Storage error');
      await expect(listAllJobs()).rejects.toThrow('Failed to list jobs');
    });
  });
});

// ============================================================================
// TTL Handling Tests
// ============================================================================

describe('TTL Handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should set 24-hour TTL on job creation', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockResolvedValue(undefined);

    const jobId = '550e8400-e29b-41d4-a716-446655440050';

    await createJob(jobId, 'music');

    const callArgs = mockStore.setJSON.mock.calls[0];
    const ttl = callArgs[2].metadata.ttl;

    expect(ttl).toBe('86400'); // 24 hours in seconds
  });

  it('should reset TTL on job update', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440051';
    const existingJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    await updateJob(jobId, { progress: 50 });

    const callArgs = mockStore.setJSON.mock.calls[0];
    const ttl = callArgs[2].metadata.ttl;

    expect(ttl).toBe('86400');
  });

  it('should preserve metadata on update', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440052';
    const existingJob = createMockJob(jobId, 'video', {
      createdAt: '2025-01-01T00:00:00.000Z',
    });

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockResolvedValue(undefined);

    await updateJob(jobId, { progress: 50 });

    const callArgs = mockStore.setJSON.mock.calls[0];
    const metadata = callArgs[2].metadata;

    expect(metadata.createdAt).toBe('2025-01-01T00:00:00.000Z');
    expect(metadata.type).toBe('video');
  });
});

// ============================================================================
// Error Scenarios Tests
// ============================================================================

describe('Error Scenarios', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should handle createJob storage failure', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockRejectedValue(new Error('Disk full'));

    const jobId = '550e8400-e29b-41d4-a716-446655440053';

    await expect(createJob(jobId, 'music')).rejects.toThrow('Storage error');
  });

  it('should handle getJob retrieval failure', async () => {
    const mockStore = getMockStore();
    mockStore.get.mockRejectedValue(new Error('Connection timeout'));

    const jobId = '550e8400-e29b-41d4-a716-446655440054';

    await expect(getJob(jobId)).rejects.toThrow('Storage error');
  });

  it('should handle updateJob when job does not exist', async () => {
    const mockStore = getMockStore();
    mockStore.get.mockResolvedValue(null);

    const jobId = '550e8400-e29b-41d4-a716-446655440055';

    await expect(updateJob(jobId, { progress: 50 })).rejects.toThrow('Job not found');
  });

  it('should handle updateJob storage failure', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440056';
    const existingJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.setJSON.mockRejectedValue(new Error('Write error'));

    await expect(updateJob(jobId, { progress: 50 })).rejects.toThrow('Storage error');
  });

  it('should handle deleteJob storage failure', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440057';
    const existingJob = createMockJob(jobId, 'music');

    mockStore.get.mockResolvedValue(existingJob);
    mockStore.delete.mockRejectedValue(new Error('Delete permission denied'));

    await expect(deleteJob(jobId)).rejects.toThrow('Storage error');
  });

  it('should handle listAllJobs retrieval failure', async () => {
    const mockStore = getMockStore();
    mockStore.list.mockRejectedValue(new Error('List operation failed'));

    await expect(listAllJobs()).rejects.toThrow('Storage error');
  });

  it('should preserve original error message in storage errors', async () => {
    const mockStore = getMockStore();
    mockStore.setJSON.mockRejectedValue(new Error('Custom error message'));

    const jobId = '550e8400-e29b-41d4-a716-446655440058';

    try {
      await createJob(jobId, 'music');
    } catch (error) {
      expect(error instanceof Error).toBe(true);
      expect((error as Error).message).toContain('Custom error message');
    }
  });
});

// ============================================================================
// Integration Tests
// ============================================================================

describe('Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should create, retrieve, update, and delete a job', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440059';

    // Create
    mockStore.setJSON.mockResolvedValue(undefined);
    const createdJob = await createJob(jobId, 'music', { prompt: 'test' });
    expect(createdJob.status).toBe('pending');

    // Retrieve
    mockStore.get.mockResolvedValue(createdJob);
    const retrievedJob = await getJob(jobId);
    expect(retrievedJob).toEqual(createdJob);

    // Update
    mockStore.get.mockResolvedValue(createdJob);
    mockStore.setJSON.mockResolvedValue(undefined);
    const updatedJob = await updateJob(jobId, { status: 'completed', progress: 100 });
    expect(updatedJob.status).toBe('completed');

    // Delete
    mockStore.get.mockResolvedValue(updatedJob);
    mockStore.delete.mockResolvedValue(undefined);
    const deleted = await deleteJob(jobId);
    expect(deleted).toBe(true);
  });

  it('should handle job lifecycle for music generation', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440060';

    // Create pending job
    mockStore.setJSON.mockResolvedValue(undefined);
    const job = await createJob(jobId, 'music', { prompt: 'epic', duration: 60 });

    // Update to processing
    mockStore.get.mockResolvedValue(job);
    mockStore.setJSON.mockResolvedValue(undefined);
    let updated = await updateJob(jobId, {
      status: 'processing',
      progress: 25,
      externalJobId: 'ext-123',
    });
    expect(updated.status).toBe('processing');
    expect(isJobTerminal(updated)).toBe(false);

    // Update to completed with result
    mockStore.get.mockResolvedValue(updated);
    updated = await updateJob(jobId, {
      status: 'completed',
      progress: 100,
      result: {
        type: 'music',
        url: 'https://example.com/music.mp3',
        duration: 60,
        format: 'mp3',
      },
    });
    expect(updated.status).toBe('completed');
    expect(isJobTerminal(updated)).toBe(true);

    // Convert to response
    const response = jobToResponse(updated);
    expect(response.result).toBeDefined();
  });

  it('should handle job lifecycle for video generation with failure', async () => {
    const mockStore = getMockStore();
    const jobId = '550e8400-e29b-41d4-a716-446655440061';

    // Create pending job
    mockStore.setJSON.mockResolvedValue(undefined);
    const job = await createJob(jobId, 'video', { prompt: 'flying bird' });

    // Update to processing
    mockStore.get.mockResolvedValue(job);
    mockStore.setJSON.mockResolvedValue(undefined);
    let updated = await updateJob(jobId, {
      status: 'processing',
      progress: 50,
      message: 'Rendering frames...',
    });

    // Update to failed with error
    mockStore.get.mockResolvedValue(updated);
    updated = await updateJob(jobId, {
      status: 'failed',
      error: {
        code: 'TIMEOUT',
        message: 'Video generation timed out',
        timestamp: new Date().toISOString(),
        retryable: true,
      },
    });
    expect(updated.status).toBe('failed');
    expect(isJobTerminal(updated)).toBe(true);

    // Convert to response
    const response = jobToResponse(updated);
    expect(response.error).toBeDefined();
    expect(response.error?.retryable).toBe(true);
  });
});
