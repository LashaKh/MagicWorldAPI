/**
 * Job Storage Implementation using Netlify Blobs
 *
 * Provides key-value storage for async job tracking (music, video generation).
 * Uses Netlify Blobs API for persistent, scalable storage with automatic TTL.
 *
 * Key Features:
 * - Create new jobs with pending status
 * - Retrieve job data by ID
 * - Update job progress, status, and results
 * - Delete completed jobs (optional cleanup)
 * - Automatic 24-hour TTL (Time To Live) for all jobs
 * - Type-safe storage with error handling
 *
 * @version 1.0.0
 */

import { getStore } from '@netlify/blobs';
import type {
  JobStatus,
  JobStatusResponse,
  GenerationResult,
  ErrorDetails,
} from '../types';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * Job data structure stored in Netlify Blobs
 * Contains all information needed to track an async generation job
 */
export interface StoredJob {
  /** Unique job identifier (UUID v4) */
  jobId: string;
  /** Current job status */
  status: JobStatus;
  /** Completion percentage (0-100) */
  progress: number;
  /** Optional human-readable status message */
  message?: string;
  /** Optional generation result when completed */
  result?: GenerationResult;
  /** Optional error details when failed */
  error?: ErrorDetails;
  /** Timestamp when job was created (ISO 8601) */
  createdAt: string;
  /** Timestamp when job was last updated (ISO 8601) */
  updatedAt: string;
  /** Job type for tracking purposes */
  type: 'music' | 'video';
  /** Original request parameters for debugging/retry */
  requestData?: Record<string, any>;
  /** External API job ID (for polling third-party services) */
  externalJobId?: string;
}

/**
 * Partial update object for job modifications
 * Only specified fields will be updated
 */
export interface JobUpdate {
  status?: JobStatus;
  progress?: number;
  message?: string;
  result?: GenerationResult;
  error?: ErrorDetails;
  externalJobId?: string;
}

// ============================================================================
// Constants
// ============================================================================

/**
 * Netlify Blobs store name for job storage
 * All jobs are stored in this dedicated blob store
 */
const JOBS_STORE_NAME = 'ai-media-jobs';

/**
 * Time To Live (TTL) for job entries in seconds
 * Jobs automatically expire after 24 hours (86400 seconds)
 */
const JOB_TTL_SECONDS = 86400; // 24 hours

/**
 * Prefix for all job keys in blob storage
 * Helps organize and query jobs efficiently
 */
const JOB_KEY_PREFIX = 'job:';

// ============================================================================
// Blob Store Instance
// ============================================================================

/**
 * In-memory storage fallback for local development
 * Only used when Netlify Blobs is not available
 */
const inMemoryStore = new Map<string, StoredJob>();

/**
 * Checks if we're in a Netlify environment with Blobs support
 * Only returns true if NETLIFY_BLOBS_CONTEXT is set (production)
 */
function isNetlifyEnvironment(): boolean {
  const blobsContext = process.env.NETLIFY_BLOBS_CONTEXT;
  // Check if it exists and is not the string 'undefined'
  return !!(blobsContext && blobsContext !== 'undefined');
}

/**
 * Gets the Netlify Blobs store instance for jobs
 * Falls back to in-memory storage for local development
 *
 * @returns Netlify Blobs store instance or in-memory adapter
 */
function getJobStore() {
  const hasBlobs = isNetlifyEnvironment();
  console.log('[JobStore] Environment check:', {
    hasBlobs,
    NETLIFY_BLOBS_CONTEXT: process.env.NETLIFY_BLOBS_CONTEXT,
    NETLIFY: process.env.NETLIFY,
    NODE_ENV: process.env.NODE_ENV
  });

  if (hasBlobs) {
    console.log('[JobStore] Using Netlify Blobs storage');
    return getStore({
      name: JOBS_STORE_NAME,
      consistency: 'strong', // Ensure read-after-write consistency
    });
  }

  // Return in-memory adapter for local development
  console.log('[JobStore] Using in-memory storage fallback');
  return {
    async setJSON(key: string, value: any, options?: any) {
      inMemoryStore.set(key, value);
    },
    async get(key: string, options?: any) {
      return inMemoryStore.get(key) || null;
    },
    async delete(key: string) {
      inMemoryStore.delete(key);
    },
    async list(options?: any) {
      const prefix = options?.prefix || '';
      const blobs = Array.from(inMemoryStore.keys())
        .filter(key => key.startsWith(prefix))
        .map(key => ({ key }));
      return { blobs };
    }
  };
}

/**
 * Generates the blob storage key for a job ID
 *
 * @param jobId - The job identifier
 * @returns Prefixed storage key
 * @example
 * getJobKey("550e8400-e29b-41d4-a716-446655440000")
 * // Returns: "job:550e8400-e29b-41d4-a716-446655440000"
 */
function getJobKey(jobId: string): string {
  return `${JOB_KEY_PREFIX}${jobId}`;
}

// ============================================================================
// Core Storage Operations
// ============================================================================

/**
 * Creates a new job entry in blob storage
 *
 * Stores the job with initial "pending" status and 24-hour TTL.
 * The job can be polled via getJob() until completed or failed.
 *
 * @param jobId - Unique job identifier (UUID v4)
 * @param jobType - Type of job ('music' or 'video')
 * @param requestData - Optional original request parameters for debugging
 * @returns The created job data
 * @throws Error if storage operation fails
 *
 * @example
 * const job = await createJob(
 *   "550e8400-e29b-41d4-a716-446655440000",
 *   "music",
 *   { prompt: "epic orchestral", duration: 60 }
 * );
 */
export async function createJob(
  jobId: string,
  jobType: 'music' | 'video',
  requestData?: Record<string, any>
): Promise<StoredJob> {
  try {
    const store = getJobStore();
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

    // Store job with TTL metadata
    await store.setJSON(getJobKey(jobId), job, {
      metadata: {
        ttl: JOB_TTL_SECONDS.toString(),
        createdAt: now,
        type: jobType,
      },
    });

    return job;
  } catch (error) {
    console.error(`Failed to create job ${jobId}:`, error);
    throw new Error(
      `Storage error: Failed to create job - ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Retrieves a job from blob storage by ID
 *
 * Returns null if the job doesn't exist or has expired (24h TTL).
 * Jobs are automatically deleted by Netlify after their TTL expires.
 *
 * @param jobId - The job identifier to retrieve
 * @returns The job data if found, null otherwise
 * @throws Error if storage operation fails
 *
 * @example
 * const job = await getJob("550e8400-e29b-41d4-a716-446655440000");
 * if (job) {
 *   console.log(`Job status: ${job.status}`);
 * } else {
 *   console.log("Job not found or expired");
 * }
 */
export async function getJob(jobId: string): Promise<StoredJob | null> {
  try {
    const store = getJobStore();
    const job = await store.get(getJobKey(jobId), { type: 'json' });

    if (!job) {
      return null;
    }

    return job as StoredJob;
  } catch (error) {
    console.error(`Failed to retrieve job ${jobId}:`, error);
    throw new Error(
      `Storage error: Failed to retrieve job - ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Updates an existing job with new data
 *
 * Only the fields specified in the updates object will be modified.
 * The updatedAt timestamp is automatically refreshed on each update.
 * The 24-hour TTL is reset from the time of update.
 *
 * @param jobId - The job identifier to update
 * @param updates - Partial job data to update
 * @returns The updated job data
 * @throws Error if job not found or storage operation fails
 *
 * @example
 * // Update job to processing status
 * await updateJob("550e8400-...", {
 *   status: "processing",
 *   progress: 25,
 *   message: "Generating audio..."
 * });
 *
 * // Mark job as completed with result
 * await updateJob("550e8400-...", {
 *   status: "completed",
 *   progress: 100,
 *   result: {
 *     type: "music",
 *     url: "https://cdn.example.com/music.mp3",
 *     duration: 60,
 *     format: "mp3"
 *   }
 * });
 */
export async function updateJob(
  jobId: string,
  updates: JobUpdate
): Promise<StoredJob> {
  try {
    const store = getJobStore();

    // Retrieve existing job
    const existingJob = await getJob(jobId);
    if (!existingJob) {
      throw new Error(`Job not found: ${jobId}`);
    }

    // Merge updates with existing job data
    const updatedJob: StoredJob = {
      ...existingJob,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    // Save updated job with reset TTL
    await store.setJSON(getJobKey(jobId), updatedJob, {
      metadata: {
        ttl: JOB_TTL_SECONDS.toString(),
        createdAt: existingJob.createdAt,
        updatedAt: updatedJob.updatedAt,
        type: existingJob.type,
      },
    });

    return updatedJob;
  } catch (error) {
    console.error(`Failed to update job ${jobId}:`, error);

    // Re-throw job not found errors as-is
    if (error instanceof Error && error.message.includes('Job not found')) {
      throw error;
    }

    throw new Error(
      `Storage error: Failed to update job - ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Deletes a job from blob storage
 *
 * Use this to manually clean up completed or failed jobs.
 * Jobs are automatically deleted after 24 hours, so manual
 * deletion is optional and primarily for immediate cleanup.
 *
 * @param jobId - The job identifier to delete
 * @returns true if job was deleted, false if job didn't exist
 * @throws Error if storage operation fails
 *
 * @example
 * // Clean up after successful completion
 * const job = await getJob(jobId);
 * if (job?.status === 'completed') {
 *   await deleteJob(jobId);
 * }
 */
export async function deleteJob(jobId: string): Promise<boolean> {
  try {
    const store = getJobStore();

    // Check if job exists before attempting deletion
    const existingJob = await getJob(jobId);
    if (!existingJob) {
      return false;
    }

    // Delete the job
    await store.delete(getJobKey(jobId));
    return true;
  } catch (error) {
    console.error(`Failed to delete job ${jobId}:`, error);
    throw new Error(
      `Storage error: Failed to delete job - ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Converts a StoredJob to a JobStatusResponse
 *
 * Helper to transform internal storage format to API response format.
 * Strips internal fields like createdAt, type, requestData, externalJobId.
 *
 * @param job - The stored job data
 * @returns Job status response for API
 *
 * @example
 * const storedJob = await getJob(jobId);
 * if (storedJob) {
 *   const response = jobToResponse(storedJob);
 *   return { statusCode: 200, body: JSON.stringify(response) };
 * }
 */
export function jobToResponse(job: StoredJob): JobStatusResponse {
  return {
    jobId: job.jobId,
    status: job.status,
    progress: job.progress,
    ...(job.message && { message: job.message }),
    ...(job.result && { result: job.result }),
    ...(job.error && { error: job.error }),
  };
}

/**
 * Checks if a job is in a terminal state (completed or failed)
 *
 * Useful for determining if polling should stop or if cleanup is needed.
 *
 * @param job - The job to check
 * @returns true if job is completed or failed, false otherwise
 *
 * @example
 * const job = await getJob(jobId);
 * if (job && isJobTerminal(job)) {
 *   // Stop polling, return final result
 *   return jobToResponse(job);
 * }
 */
export function isJobTerminal(job: StoredJob): boolean {
  return job.status === 'completed' || job.status === 'failed';
}

/**
 * Lists all jobs in storage (for debugging/admin purposes)
 *
 * WARNING: This can be expensive if there are many jobs.
 * Use sparingly and consider pagination for production admin UIs.
 *
 * @returns Array of all stored jobs
 * @throws Error if storage operation fails
 *
 * @example
 * const allJobs = await listAllJobs();
 * console.log(`Total active jobs: ${allJobs.length}`);
 */
export async function listAllJobs(): Promise<StoredJob[]> {
  try {
    const store = getJobStore();
    const jobs: StoredJob[] = [];

    // List all blobs with job prefix
    const { blobs } = await store.list({ prefix: JOB_KEY_PREFIX });

    // Fetch each job's data
    for (const blob of blobs) {
      const job = await store.get(blob.key, { type: 'json' });
      if (job) {
        jobs.push(job as StoredJob);
      }
    }

    return jobs;
  } catch (error) {
    console.error('Failed to list jobs:', error);
    throw new Error(
      `Storage error: Failed to list jobs - ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

// ============================================================================
// Exports
// ============================================================================

export {
  // Constants
  JOBS_STORE_NAME,
  JOB_TTL_SECONDS,
  JOB_KEY_PREFIX,
};
