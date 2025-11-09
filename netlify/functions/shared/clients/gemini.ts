/**
 * Gemini API Client
 *
 * Handles image generation using Google's Gemini API via the @google/generative-ai SDK.
 * Extends BaseClient to provide retry logic, timeout handling, and error mapping.
 *
 * @module shared/clients/gemini
 * @version 1.0.0
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { BaseClient, ApiError } from './base-client.js';
import type { ClientConfig } from './base-client.js';
import type { ImageGenerationRequest, ImageGenerationResponse } from '../types.js';

// ============================================================================
// Types
// ============================================================================


// ============================================================================
// Gemini Client Class
// ============================================================================

/**
 * Client for interacting with Google Gemini API for image generation
 */
export class GeminiClient extends BaseClient {
  private genAI: GoogleGenerativeAI;
  private model: string;

  /**
   * Create a new Gemini API client
   * @param apiKey - Gemini API key
   * @param config - Optional client configuration
   */
  constructor(apiKey: string, config?: Partial<ClientConfig>) {
    // Initialize base client with Gemini-specific defaults
    super({
      baseUrl: 'https://generativelanguage.googleapis.com',
      apiKey,
      authMethod: 'api-key',
      timeoutMs: config?.timeoutMs ?? 30000,
      retryConfig: {
        maxRetries: config?.retryConfig?.maxRetries ?? 3,
        initialDelayMs: config?.retryConfig?.initialDelayMs ?? 1000,
        maxDelayMs: config?.retryConfig?.maxDelayMs ?? 30000,
        backoffMultiplier: config?.retryConfig?.backoffMultiplier ?? 2,
      },
    });

    // Initialize Google Generative AI SDK
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = 'gemini-2.5-flash-image'; // Image generation model
  }

  /**
   * Generate an image from a text prompt
   * @param request - Image generation request with prompt
   * @returns Promise<ImageGenerationResponse>
   * @throws ApiError on failure
   */
  async generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResponse> {
    // Wrap the SDK call to use retry logic from base client
    return this.withRetry(async () => {
      try {
        // Get the generative model
        const model = this.genAI.getGenerativeModel({ model: this.model });

        // Generate content
        const result = await model.generateContent(request.prompt);
        const response = await result.response;

        // Extract image data from response
        const imageData = this.extractImageData(response);

        if (!imageData) {
          throw this.createApiError(
            500,
            'Internal Server Error',
            'API_ERROR',
            'No image data returned from Gemini API',
            false
          );
        }

        // Return formatted response
        return {
          success: true,
          image: `data:${imageData.mimeType};base64,${imageData.data}`,
          mimeType: imageData.mimeType,
          generatedAt: new Date().toISOString(),
        };
      } catch (error) {
        // Handle SDK-specific errors
        if (this.isGeminiError(error)) {
          throw this.mapGeminiError(error);
        }

        // Re-throw if already an ApiError
        if (error instanceof ApiError) {
          throw error;
        }

        // Handle unknown errors
        throw this.createApiError(
          500,
          'Internal Server Error',
          'INTERNAL_ERROR',
          `Unexpected error during image generation: ${error instanceof Error ? error.message : String(error)}`,
          false
        );
      }
    });
  }

  /**
   * Execute an operation with retry logic
   * @private
   */
  private async withRetry<T>(operation: () => Promise<T>): Promise<T> {
    const { maxRetries } = this.retryConfig;
    let lastError: ApiError | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as ApiError;

        // Check if error is retryable
        if (!lastError.details?.retryable || attempt === maxRetries) {
          throw error;
        }

        // Calculate exponential backoff delay
        const delayMs = this.calculateBackoffDelay(attempt);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }

    throw lastError;
  }

  /**
   * Extract base64 image data from Gemini response
   * @private
   */
  private extractImageData(response: any): { mimeType: string; data: string } | null {
    try {
      // Navigate through response structure to find image data
      const candidates = response.candidates;
      if (!candidates || !Array.isArray(candidates) || candidates.length === 0) {
        return null;
      }

      const firstCandidate = candidates[0];
      if (!firstCandidate.content?.parts || !Array.isArray(firstCandidate.content.parts)) {
        return null;
      }

      // Find the part containing inline image data
      for (const part of firstCandidate.content.parts) {
        if (part.inlineData?.data && part.inlineData?.mimeType) {
          return {
            mimeType: part.inlineData.mimeType,
            data: part.inlineData.data,
          };
        }
      }

      return null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Check if an error is a Gemini SDK error
   * @private
   */
  private isGeminiError(error: any): boolean {
    return (
      error &&
      typeof error === 'object' &&
      ('status' in error || 'statusCode' in error || 'code' in error)
    );
  }

  /**
   * Map Gemini SDK errors to standard ApiError
   * @private
   */
  private mapGeminiError(error: any): ApiError {
    const statusCode = error.status || error.statusCode || 500;
    const message = error.message || 'Gemini API error';

    // Map status codes to error codes
    let errorCode: any = 'API_ERROR';
    let retryable = false;

    switch (statusCode) {
      case 400:
        errorCode = 'INVALID_PARAMETERS';
        retryable = false;
        break;
      case 401:
      case 403:
        errorCode = 'UNAUTHORIZED';
        retryable = false;
        break;
      case 429:
        errorCode = 'RATE_LIMIT_EXCEEDED';
        retryable = true;
        break;
      case 500:
        errorCode = 'INTERNAL_ERROR';
        retryable = true;
        break;
      case 503:
        errorCode = 'SERVICE_UNAVAILABLE';
        retryable = true;
        break;
      case 504:
        errorCode = 'TIMEOUT';
        retryable = true;
        break;
      default:
        if (statusCode >= 500) {
          errorCode = 'API_ERROR';
          retryable = true;
        } else {
          errorCode = 'INVALID_PARAMETERS';
          retryable = false;
        }
    }

    return this.createApiError(
      statusCode,
      error.statusText || 'Gemini API Error',
      errorCode,
      message,
      retryable,
      { originalError: error }
    );
  }

  /**
   * Set the model to use for image generation
   * @param model - Gemini model name (e.g., 'gemini-1.5-flash', 'gemini-1.5-pro')
   */
  setModel(model: string): void {
    this.model = model;
  }

  /**
   * Get the current model being used
   * @returns Current model name
   */
  getModel(): string {
    return this.model;
  }
}
