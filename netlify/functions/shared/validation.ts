/**
 * Validation Utilities for AI Media Generation API
 *
 * Provides Zod schemas for runtime validation with TypeScript type inference.
 * Used for validating all API requests (image, music, video generation).
 *
 * @version 1.0.0
 */

import { z } from 'zod';

// ============================================================================
// Validation Constants
// ============================================================================

const IMAGE_PROMPT_MIN = 1;
const IMAGE_PROMPT_MAX = 500;

const MUSIC_PROMPT_MIN = 1;
const MUSIC_PROMPT_MAX = 500;
const MUSIC_DURATION_MIN = 30;
const MUSIC_DURATION_MAX = 180;
const MUSIC_LYRICS_MAX = 5000;

const VIDEO_PROMPT_MIN = 1;
const VIDEO_PROMPT_MAX = 1000;
const VIDEO_DURATION_MIN = 3;
const VIDEO_DURATION_MAX = 30;

// ============================================================================
// Zod Schemas for Type Inference
// ============================================================================

/**
 * Schema for image generation requests
 *
 * @description Validates:
 * - prompt: required string, 1-500 characters
 *
 * @example
 * const result = imageRequestSchema.parse({ prompt: "A serene mountain landscape" });
 */
export const imageRequestSchema = z.object({
  prompt: z
    .string()
    .min(IMAGE_PROMPT_MIN, {
      message: `Prompt must be at least ${IMAGE_PROMPT_MIN} character`,
    })
    .max(IMAGE_PROMPT_MAX, {
      message: `Prompt must not exceed ${IMAGE_PROMPT_MAX} characters`,
    }),
});

/**
 * Schema for music generation requests
 *
 * @description Validates:
 * - prompt: optional string, 1-500 characters
 * - mood: optional string descriptor (e.g., epic, calm, energetic)
 * - style: optional string descriptor (e.g., orchestral, electronic, rock)
 * - duration: optional number, 30-180 seconds
 * - lyrics: optional string, up to 5000 characters
 * - instrumental: optional boolean (true for instrumental, false for vocal)
 * - model: optional enum (suno, producer, nuro)
 *
 * @example
 * const result = musicRequestSchema.parse({
 *   prompt: "Upbeat electronic dance music",
 *   mood: "energetic",
 *   style: "electronic",
 *   duration: 60,
 *   instrumental: true,
 *   model: "suno",
 * });
 */
export const musicRequestSchema = z.object({
  prompt: z
    .string()
    .min(MUSIC_PROMPT_MIN, {
      message: `Prompt must be at least ${MUSIC_PROMPT_MIN} character`,
    })
    .max(MUSIC_PROMPT_MAX, {
      message: `Prompt must not exceed ${MUSIC_PROMPT_MAX} characters`,
    })
    .optional(),
  mood: z.string().optional(),
  style: z.string().optional(),
  duration: z
    .number()
    .int({
      message: 'Duration must be an integer',
    })
    .min(MUSIC_DURATION_MIN, {
      message: `Duration must be at least ${MUSIC_DURATION_MIN} seconds`,
    })
    .max(MUSIC_DURATION_MAX, {
      message: `Duration must not exceed ${MUSIC_DURATION_MAX} seconds`,
    })
    .optional(),
  lyrics: z
    .string()
    .max(MUSIC_LYRICS_MAX, {
      message: `Lyrics must not exceed ${MUSIC_LYRICS_MAX} characters`,
    })
    .optional(),
  instrumental: z.boolean().optional(),
  model: z.enum(['suno', 'producer', 'nuro']).optional(),
});

/**
 * Schema for video generation requests
 *
 * @description Validates:
 * - prompt: required string, 1-1000 characters
 * - duration: optional number, 3-30 seconds
 * - webhookUrl: optional valid URL for completion notifications
 *
 * @example
 * const result = videoRequestSchema.parse({
 *   prompt: "A person dancing in a colorful room",
 *   duration: 10,
 *   webhookUrl: "https://example.com/webhook",
 * });
 */
export const videoRequestSchema = z.object({
  prompt: z
    .string()
    .min(VIDEO_PROMPT_MIN, {
      message: `Prompt must be at least ${VIDEO_PROMPT_MIN} character`,
    })
    .max(VIDEO_PROMPT_MAX, {
      message: `Prompt must not exceed ${VIDEO_PROMPT_MAX} characters`,
    }),
  duration: z
    .number()
    .int({
      message: 'Duration must be an integer',
    })
    .min(VIDEO_DURATION_MIN, {
      message: `Duration must be at least ${VIDEO_DURATION_MIN} seconds`,
    })
    .max(VIDEO_DURATION_MAX, {
      message: `Duration must not exceed ${VIDEO_DURATION_MAX} seconds`,
    })
    .optional(),
  webhookUrl: z
    .string()
    .url({
      message: 'webhookUrl must be a valid URL',
    })
    .optional(),
});

// ============================================================================
// Type Exports for TypeScript Inference
// ============================================================================

/**
 * TypeScript type inferred from imageRequestSchema
 * Ensures runtime validation aligns with compile-time types
 */
export type ValidatedImageRequest = z.infer<typeof imageRequestSchema>;

/**
 * TypeScript type inferred from musicRequestSchema
 * Ensures runtime validation aligns with compile-time types
 */
export type ValidatedMusicRequest = z.infer<typeof musicRequestSchema>;

/**
 * TypeScript type inferred from videoRequestSchema
 * Ensures runtime validation aligns with compile-time types
 */
export type ValidatedVideoRequest = z.infer<typeof videoRequestSchema>;

// ============================================================================
// Validation Functions
// ============================================================================

/**
 * Validates an image generation request
 *
 * @param data - The data to validate (typically from request body)
 * @returns ValidatedImageRequest with typed prompt
 * @throws {z.ZodError} if validation fails
 *
 * @example
 * try {
 *   const validated = validateImageRequest(requestBody);
 *   console.log(validated.prompt); // TypeScript knows this is a string
 * } catch (error) {
 *   if (error instanceof z.ZodError) {
 *     console.error(error.errors); // Array of validation errors
 *   }
 * }
 */
export function validateImageRequest(
  data: unknown
): ValidatedImageRequest {
  return imageRequestSchema.parse(data);
}

/**
 * Safely validates an image generation request without throwing
 *
 * @param data - The data to validate
 * @returns { success: true, data } or { success: false, error }
 *
 * @example
 * const result = safeValidateImageRequest(requestBody);
 * if (result.success) {
 *   console.log(result.data.prompt);
 * } else {
 *   console.error(result.error.errors);
 * }
 */
export function safeValidateImageRequest(data: unknown) {
  return imageRequestSchema.safeParse(data);
}

/**
 * Validates a music generation request
 *
 * @param data - The data to validate
 * @returns ValidatedMusicRequest with typed optional fields
 * @throws {z.ZodError} if validation fails
 *
 * @example
 * try {
 *   const validated = validateMusicRequest(requestBody);
 *   console.log(validated.duration); // TypeScript knows this is number | undefined
 *   console.log(validated.model); // TypeScript knows this is 'suno' | 'producer' | 'nuro' | undefined
 * } catch (error) {
 *   if (error instanceof z.ZodError) {
 *     console.error(error.errors);
 *   }
 * }
 */
export function validateMusicRequest(
  data: unknown
): ValidatedMusicRequest {
  return musicRequestSchema.parse(data);
}

/**
 * Safely validates a music generation request without throwing
 *
 * @param data - The data to validate
 * @returns { success: true, data } or { success: false, error }
 *
 * @example
 * const result = safeValidateMusicRequest(requestBody);
 * if (result.success) {
 *   console.log(result.data.model);
 * } else {
 *   console.error(result.error.errors);
 * }
 */
export function safeValidateMusicRequest(data: unknown) {
  return musicRequestSchema.safeParse(data);
}

/**
 * Validates a video generation request
 *
 * @param data - The data to validate
 * @returns ValidatedVideoRequest with typed prompt and optional fields
 * @throws {z.ZodError} if validation fails
 *
 * @example
 * try {
 *   const validated = validateVideoRequest(requestBody);
 *   console.log(validated.prompt); // TypeScript knows this is a string
 *   console.log(validated.webhookUrl); // TypeScript knows this is string | undefined
 * } catch (error) {
 *   if (error instanceof z.ZodError) {
 *     console.error(error.errors);
 *   }
 * }
 */
export function validateVideoRequest(
  data: unknown
): ValidatedVideoRequest {
  return videoRequestSchema.parse(data);
}

/**
 * Safely validates a video generation request without throwing
 *
 * @param data - The data to validate
 * @returns { success: true, data } or { success: false, error }
 *
 * @example
 * const result = safeValidateVideoRequest(requestBody);
 * if (result.success) {
 *   console.log(result.data.webhookUrl);
 * } else {
 *   console.error(result.error.errors);
 * }
 */
export function safeValidateVideoRequest(data: unknown) {
  return videoRequestSchema.safeParse(data);
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Formats Zod validation errors into a user-friendly message
 *
 * @param error - Zod validation error
 * @returns Comma-separated list of validation errors
 *
 * @example
 * try {
 *   validateImageRequest(data);
 * } catch (error) {
 *   if (error instanceof z.ZodError) {
 *     const message = formatValidationError(error);
 *     console.error(message); // "Prompt must be at least 1 character, Duration must be between 30-180 seconds"
 *   }
 * }
 */
export function formatValidationError(error: z.ZodError): string {
  return error.errors
    .map((err) => {
      const path = err.path.join('.');
      return `${path}: ${err.message}`;
    })
    .join(', ');
}

/**
 * Converts Zod validation error to detailed error object
 *
 * @param error - Zod validation error
 * @returns Object with structured validation details
 *
 * @example
 * try {
 *   validateImageRequest(data);
 * } catch (error) {
 *   if (error instanceof z.ZodError) {
 *     const details = getValidationErrorDetails(error);
 *     console.error(details);
 *     // { message: "...", fields: { prompt: "..." } }
 *   }
 * }
 */
export function getValidationErrorDetails(error: z.ZodError) {
  const fields: Record<string, string[]> = {};

  error.errors.forEach((err) => {
    const path = err.path.join('.');
    if (!fields[path]) {
      fields[path] = [];
    }
    fields[path].push(err.message);
  });

  return {
    message: formatValidationError(error),
    fields,
  };
}
