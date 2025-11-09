/**
 * AI Music API Client
 *
 * Client for AI Music API service that provides asynchronous music generation.
 * Supports multiple models (Suno, Producer, Nuro) and async job tracking.
 *
 * @version 1.0.0
 */

import { BaseClient, ApiError } from './base-client.js';
import type { MusicGenerationRequest, AudioFormat } from '../types.js';

// ============================================================================
// Configuration Types
// ============================================================================

export interface AIMusicClientConfig {
  /** AI Music API key (Bearer token) */
  apiKey: string;
  /** Request timeout in milliseconds (default: 30000) */
  timeoutMs?: number;
  /** Retry configuration */
  retryConfig?: {
    maxRetries?: number;
    initialDelayMs?: number;
    maxDelayMs?: number;
    backoffMultiplier?: number;
  };
}

// ============================================================================
// API Types
// ============================================================================

/**
 * Response when creating a music generation job
 */
export interface MusicJobResponse {
  /** Job ID from AI Music API */
  jobId: string;
  /** Job status */
  status: 'pending' | 'processing' | 'completed' | 'failed';
  /** Estimated completion time in seconds */
  estimatedTime?: number;
}

/**
 * Response when polling job status
 */
export interface MusicJobStatusResponse {
  /** Job ID */
  jobId: string;
  /** Current status */
  status: 'pending' | 'processing' | 'completed' | 'failed';
  /** Progress percentage (0-100) */
  progress: number;
  /** Result URL when completed */
  url?: string;
  /** Duration in seconds when completed */
  duration?: number;
  /** Audio format when completed */
  format?: AudioFormat;
  /** Error message if failed */
  error?: string;
}

// ============================================================================
// AI Music API Client
// ============================================================================

/**
 * Client for interacting with AI Music API
 * Handles music generation requests and job status polling
 */
export class AIMusicClient extends BaseClient {
  constructor(config: AIMusicClientConfig) {
    const baseUrl = process.env.AI_MUSIC_API_BASE_URL || 'https://api.aimusicapi.ai/api/v1/';
    super({
      baseUrl,
      apiKey: config.apiKey,
      authMethod: 'bearer',
      timeoutMs: config.timeoutMs ?? 30000,
      retryConfig: config.retryConfig,
    });
  }

  /**
   * Creates a music generation job
   *
   * @param request - Music generation parameters
   * @returns Job creation response with job ID
   * @throws {ApiError} if request fails
   *
   * @example
   * const client = new AIMusicClient({ apiKey: 'sk-...' });
   * const job = await client.generateMusic({
   *   prompt: "Epic orchestral music",
   *   duration: 60,
   *   model: "suno"
   * });
   * console.log(`Job created: ${job.jobId}`);
   */
  async generateMusic(request: MusicGenerationRequest): Promise<MusicJobResponse> {
    try {
      // Build description prompt from mood, style, and other parameters
      let description = '';
      if (request.mood || request.style) {
        const parts = [];
        if (request.mood) parts.push(`${request.mood} mood`);
        if (request.style) parts.push(`${request.style} style`);
        description = parts.join(', ');
      } else if (request.prompt) {
        description = request.prompt;
      } else {
        description = 'Generate music';
      }

      // Map model names to API model versions
      const modelMap: Record<string, string> = {
        'suno': 'chirp-v4',
        'producer': 'chirp-v3-5',
        'nuro': 'chirp-v3-0',
      };
      const modelVersion = request.model ? modelMap[request.model] || 'chirp-v4' : 'chirp-v4';

      // Build request body for AI Music API (aimusicapi.ai format)
      const requestBody: Record<string, any> = {
        custom_mode: !!request.lyrics, // Use custom mode if lyrics are provided
        gpt_description_prompt: description,
        make_instrumental: request.instrumental ?? false,
        mv: modelVersion,
      };

      // Add lyrics if provided (for custom mode)
      if (request.lyrics) {
        requestBody.prompt = request.lyrics;
      }

      // Make API request to create music generation job
      const response = await this.request<MusicJobResponse>('suno/create', {
        method: 'POST',
        body: requestBody,
      });

      return response.data;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }

      throw new ApiError({
        statusCode: 500,
        statusText: 'Internal Server Error',
        errorCode: 'API_ERROR',
        message: `Failed to create music generation job: ${error instanceof Error ? error.message : String(error)}`,
        retryable: false,
      });
    }
  }

  /**
   * Polls the status of a music generation job
   *
   * @param jobId - The job ID to check
   * @returns Job status response with progress and optional result
   * @throws {ApiError} if request fails
   *
   * @example
   * const client = new AIMusicClient({ apiKey: 'sk-...' });
   * const status = await client.getJobStatus('job-123');
   * console.log(`Progress: ${status.progress}%`);
   * if (status.status === 'completed' && status.url) {
   *   console.log(`Download: ${status.url}`);
   * }
   */
  async getJobStatus(jobId: string): Promise<MusicJobStatusResponse> {
    try {
      const response = await this.request<MusicJobStatusResponse>(`suno/status/${jobId}`, {
        method: 'GET',
      });

      return response.data;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }

      throw new ApiError({
        statusCode: 500,
        statusText: 'Internal Server Error',
        errorCode: 'API_ERROR',
        message: `Failed to get job status: ${error instanceof Error ? error.message : String(error)}`,
        retryable: false,
      });
    }
  }

  /**
   * Waits for a music generation job to complete
   *
   * Polls the job status at regular intervals until completed or failed.
   * Useful for testing or when you want to wait for synchronous-like behavior.
   *
   * @param jobId - The job ID to wait for
   * @param pollIntervalMs - Polling interval in milliseconds (default: 5000)
   * @param maxWaitMs - Maximum time to wait in milliseconds (default: 300000 = 5 minutes)
   * @returns Final job status
   * @throws {ApiError} if job fails or timeout is exceeded
   *
   * @example
   * const client = new AIMusicClient({ apiKey: 'sk-...' });
   * const job = await client.generateMusic({ prompt: "Calm music" });
   * const result = await client.waitForCompletion(job.jobId);
   * console.log(`Music ready: ${result.url}`);
   */
  async waitForCompletion(
    jobId: string,
    pollIntervalMs: number = 5000,
    maxWaitMs: number = 300000
  ): Promise<MusicJobStatusResponse> {
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitMs) {
      const status = await this.getJobStatus(jobId);

      if (status.status === 'completed') {
        return status;
      }

      if (status.status === 'failed') {
        throw new ApiError({
          statusCode: 500,
          statusText: 'Internal Server Error',
          errorCode: 'API_ERROR',
          message: status.error || 'Music generation failed',
          retryable: false,
          details: { jobId, status: status.status },
        });
      }

      // Wait before next poll
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    throw new ApiError({
      statusCode: 504,
      statusText: 'Gateway Timeout',
      errorCode: 'TIMEOUT',
      message: `Music generation timed out after ${maxWaitMs}ms`,
      retryable: false,
      details: { jobId, maxWaitMs },
    });
  }
}
