/**
 * fal.ai API Client
 *
 * Client for fal.ai video generation service using their queue system.
 * Supports asynchronous video generation with webhook notifications and polling.
 *
 * @version 1.0.0
 * @see https://docs.fal.ai/
 */

import { BaseClient, ApiError } from './base-client.js';
import type { VideoGenerationRequest, JobCreatedResponse, JobStatusResponse, VideoResult } from '../types.js';

// ============================================================================
// Configuration Types
// ============================================================================

export interface FalAIClientConfig {
  /** fal.ai API key */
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
// API Response Types
// ============================================================================

/**
 * Response when submitting a job to the fal.ai queue
 */
interface SubmissionResponse {
  /** Unique request ID from fal.ai queue */
  requestId: string;
  /** URL to poll for job status */
  statusUrl: string;
  /** Position in queue (if available) */
  queuePosition?: number;
}

/**
 * Response when polling job status from fal.ai queue
 */
interface QueueStatusResponse {
  /** Current job status */
  status: 'pending' | 'processing' | 'completed' | 'failed';
  /** Progress percentage (0-100) if available */
  progress?: number;
  /** Log messages from job execution */
  logs?: Array<{ message: string; timestamp: string }>;
  /** Output data when completed */
  output?: {
    url: string;
    duration?: number;
    size?: number;
    thumbnail?: string;
  };
  /** Error information if failed */
  error?: {
    code: string;
    message: string;
  };
}

// ============================================================================
// fal.ai API Client
// ============================================================================

/**
 * Client for interacting with fal.ai API
 * Handles video generation requests using the queue system
 */
export class FalAIClient extends BaseClient {
  private webhookUrl?: string;

  constructor(config: FalAIClientConfig) {
    super({
      baseUrl: 'https://fal.run',
      apiKey: config.apiKey,
      authMethod: 'api-key',
      timeoutMs: config.timeoutMs ?? 30000,
      retryConfig: config.retryConfig,
    });
  }

  /**
   * Set a default webhook URL for completion notifications
   *
   * @param url - Webhook URL to receive notifications (or undefined to clear)
   *
   * @example
   * const client = new FalAIClient({ apiKey: 'fal-...' });
   * client.setWebhookUrl('https://myapp.com/webhooks/video-complete');
   */
  setWebhookUrl(url: string | undefined): void {
    this.webhookUrl = url;
  }

  /**
   * Get the currently configured default webhook URL
   *
   * @returns The webhook URL or undefined if not set
   */
  getWebhookUrl(): string | undefined {
    return this.webhookUrl;
  }

  /**
   * Creates a video generation job using the fal.ai queue system
   *
   * @param request - Video generation parameters
   * @returns Job creation response with job ID and status URL
   * @throws {ApiError} if request fails
   *
   * @example
   * const client = new FalAIClient({ apiKey: 'fal-...' });
   * const job = await client.createVideoJob({
   *   prompt: "A beautiful sunset over the ocean with flying birds",
   *   duration: 30,
   *   webhookUrl: "https://myapp.com/webhook"
   * });
   * console.log(`Job created: ${job.jobId}`);
   * console.log(`Poll status at: ${job.statusUrl}`);
   */
  async createVideoJob(request: VideoGenerationRequest): Promise<JobCreatedResponse> {
    try {
      // Build request body for fal.ai API
      const requestBody: Record<string, any> = {
        prompt: request.prompt,
      };

      // Add optional duration
      if (request.duration !== undefined) {
        requestBody.duration = request.duration;
      }

      // Add webhook URL (request takes precedence over default)
      if (request.webhookUrl || this.webhookUrl) {
        requestBody.webhook_url = request.webhookUrl || this.webhookUrl;
      }

      // Submit to fal.ai queue system
      const response = await this.request<SubmissionResponse>(
        '/fal-ai/wan/v2.2-a14b/text-to-video',
        {
          method: 'POST',
          body: requestBody,
          headers: {
            'X-Fal-Queue': 'true', // Enable queue system for async processing
          },
        }
      );

      // Return standardized job creation response
      return {
        success: true,
        jobId: response.data.requestId,
        statusUrl: response.data.statusUrl,
        estimatedTime: this.estimateCompletionTime(request.duration),
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }

      throw new ApiError({
        statusCode: 500,
        statusText: 'Internal Server Error',
        errorCode: 'API_ERROR',
        message: `Failed to create video generation job: ${error instanceof Error ? error.message : String(error)}`,
        retryable: false,
      });
    }
  }

  /**
   * Gets the status of a video generation job from the fal.ai queue
   *
   * @param jobId - The job ID (queue request ID) to check
   * @returns Job status response with progress and optional result
   * @throws {ApiError} if request fails
   *
   * @example
   * const client = new FalAIClient({ apiKey: 'fal-...' });
   * const status = await client.getJobStatus('550e8400-e29b-41d4-a716-446655440000');
   * console.log(`Progress: ${status.progress}%`);
   * if (status.status === 'completed' && status.result) {
   *   console.log(`Video URL: ${status.result.url}`);
   * }
   */
  async getJobStatus(jobId: string): Promise<JobStatusResponse> {
    try {
      const response = await this.request<QueueStatusResponse>(
        `/queue/status/${jobId}`,
        {
          method: 'GET',
        }
      );

      const queueStatus = response.data;

      // Build standardized job status response
      const jobStatus: JobStatusResponse = {
        jobId,
        status: queueStatus.status,
        progress: this.calculateProgress(queueStatus),
        message: this.formatMessage(queueStatus),
      };

      // Add result if completed
      if (queueStatus.status === 'completed' && queueStatus.output) {
        jobStatus.result = this.extractVideoResult(queueStatus.output);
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
   * Polls for job completion with timeout
   *
   * Continuously polls the job status at regular intervals until the job
   * completes, fails, or the timeout is reached. Useful for testing or
   * when you want to wait for synchronous-like behavior.
   *
   * @param jobId - The job ID to poll
   * @param pollIntervalMs - Polling interval in milliseconds (default: 10000 = 10 seconds)
   * @param maxWaitMs - Maximum time to wait in milliseconds (default: 600000 = 10 minutes)
   * @returns Final job status
   * @throws {Error} if job doesn't complete within timeout
   *
   * @example
   * const client = new FalAIClient({ apiKey: 'fal-...' });
   * const job = await client.createVideoJob({ prompt: 'Beautiful landscape' });
   * const result = await client.pollJobCompletion(job.jobId);
   * if (result.status === 'completed' && result.result) {
   *   console.log(`Video ready: ${result.result.url}`);
   * }
   */
  async pollJobCompletion(
    jobId: string,
    pollIntervalMs: number = 10000,
    maxWaitMs: number = 600000
  ): Promise<JobStatusResponse> {
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitMs) {
      const status = await this.getJobStatus(jobId);

      // Return if job completed or failed
      if (status.status === 'completed' || status.status === 'failed') {
        return status;
      }

      // Wait before next poll
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    throw new Error(`Job ${jobId} did not complete within ${maxWaitMs}ms`);
  }

  /**
   * Estimate completion time based on video duration
   * Video generation typically takes 3-6 minutes per 30 seconds of video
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
    return 0; // pending
  }

  /**
   * Format status message for display
   * @private
   */
  private formatMessage(status: QueueStatusResponse): string {
    if (status.status === 'completed') return 'Video generation completed';
    if (status.status === 'failed') {
      return status.error?.message || 'Video generation failed';
    }
    if (status.status === 'processing') return 'Video generation in progress';
    return 'Video generation pending';
  }

  /**
   * Extract video result from fal.ai output
   * @private
   */
  private extractVideoResult(output: QueueStatusResponse['output']): VideoResult | undefined {
    if (!output || !output.url) return undefined;

    return {
      type: 'video',
      url: output.url,
      duration: output.duration || 30,
      format: 'mp4',
      resolution: '1024x576', // Default resolution for fal.ai wan model
      sizeBytes: output.size,
      thumbnailUrl: output.thumbnail,
    };
  }
}
