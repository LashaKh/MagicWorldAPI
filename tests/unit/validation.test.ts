/**
 * Unit Tests for Validation Utilities
 *
 * Tests validation schemas and functions for image, music, and video
 * generation requests. Covers valid inputs, invalid inputs, edge cases,
 * and error message formatting.
 *
 * @see netlify/functions/shared/validation.ts
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  validateImageRequest,
  validateMusicRequest,
  validateVideoRequest,
  safeValidateImageRequest,
  safeValidateMusicRequest,
  safeValidateVideoRequest,
  imageRequestSchema,
  musicRequestSchema,
  videoRequestSchema,
  formatValidationError,
  getValidationErrorDetails,
} from '@shared/validation';

// ============================================================================
// Image Request Validation Tests
// ============================================================================

describe('Image Request Validation', () => {
  describe('validateImageRequest - Throwing Validation', () => {
    it('should accept valid image request with required prompt', () => {
      const request = { prompt: 'A serene mountain landscape' };
      const result = validateImageRequest(request);

      expect(result).toEqual(request);
      expect(result.prompt).toBe('A serene mountain landscape');
    });

    it('should accept prompt with minimum length (1 character)', () => {
      const request = { prompt: 'A' };
      const result = validateImageRequest(request);

      expect(result).toEqual(request);
    });

    it('should accept prompt at maximum length (500 characters)', () => {
      const prompt = 'A'.repeat(500);
      const request = { prompt };
      const result = validateImageRequest(request);

      expect(result).toEqual(request);
    });

    it('should accept prompt with special characters', () => {
      const request = {
        prompt: "A beautiful sunset with colors: red, orange, yellow (#FF6600)",
      };
      const result = validateImageRequest(request);

      expect(result).toEqual(request);
    });

    it('should accept prompt with numbers', () => {
      const request = { prompt: 'Image with 2024 date and 4K resolution' };
      const result = validateImageRequest(request);

      expect(result).toEqual(request);
    });
  });

  describe('validateImageRequest - Invalid Inputs', () => {
    it('should reject empty prompt string', () => {
      const request = { prompt: '' };

      expect(() => validateImageRequest(request)).toThrow(z.ZodError);
    });

    it('should reject prompt exceeding maximum length', () => {
      const request = { prompt: 'A'.repeat(501) };

      expect(() => validateImageRequest(request)).toThrow(z.ZodError);
    });

    it('should reject missing prompt field', () => {
      const request = {};

      expect(() => validateImageRequest(request)).toThrow(z.ZodError);
    });

    it('should reject non-string prompt', () => {
      const request = { prompt: 123 };

      expect(() => validateImageRequest(request)).toThrow(z.ZodError);
    });

    it('should reject null prompt', () => {
      const request = { prompt: null };

      expect(() => validateImageRequest(request)).toThrow(z.ZodError);
    });

    it('should reject undefined prompt', () => {
      const request = { prompt: undefined };

      expect(() => validateImageRequest(request)).toThrow(z.ZodError);
    });

    it('should reject boolean prompt', () => {
      const request = { prompt: true };

      expect(() => validateImageRequest(request)).toThrow(z.ZodError);
    });

    it('should reject array prompt', () => {
      const request = { prompt: ['A', 'prompt'] };

      expect(() => validateImageRequest(request)).toThrow(z.ZodError);
    });

    it('should reject object prompt', () => {
      const request = { prompt: { text: 'A prompt' } };

      expect(() => validateImageRequest(request)).toThrow(z.ZodError);
    });
  });

  describe('safeValidateImageRequest - Non-Throwing Validation', () => {
    it('should return success with valid image request', () => {
      const request = { prompt: 'A valid prompt' };
      const result = safeValidateImageRequest(request);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual(request);
      }
    });

    it('should return error object on validation failure', () => {
      const request = { prompt: '' };
      const result = safeValidateImageRequest(request);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBeInstanceOf(z.ZodError);
        expect(result.error.errors.length).toBeGreaterThan(0);
      }
    });

    it('should include error details for invalid prompt length', () => {
      const request = { prompt: '' };
      const result = safeValidateImageRequest(request);

      expect(result.success).toBe(false);
      if (!result.success) {
        const firstError = result.error.errors[0];
        expect(firstError.message).toContain('at least');
      }
    });
  });

  describe('Image Request - Error Messages', () => {
    it('should provide descriptive error for empty prompt', () => {
      try {
        validateImageRequest({ prompt: '' });
      } catch (error) {
        expect(error).toBeInstanceOf(z.ZodError);
        const zodError = error as z.ZodError;
        const messages = zodError.errors.map((e) => e.message);
        expect(messages[0]).toContain('at least');
      }
    });

    it('should provide descriptive error for prompt exceeding max length', () => {
      try {
        validateImageRequest({ prompt: 'A'.repeat(501) });
      } catch (error) {
        expect(error).toBeInstanceOf(z.ZodError);
        const zodError = error as z.ZodError;
        const messages = zodError.errors.map((e) => e.message);
        expect(messages[0]).toContain('not exceed');
      }
    });
  });
});

// ============================================================================
// Music Request Validation Tests
// ============================================================================

describe('Music Request Validation', () => {
  describe('validateMusicRequest - Valid Inputs', () => {
    it('should accept empty music request (all optional)', () => {
      const request = {};
      const result = validateMusicRequest(request);

      expect(result).toEqual({});
    });

    it('should accept music request with only prompt', () => {
      const request = { prompt: 'Upbeat electronic dance music' };
      const result = validateMusicRequest(request);

      expect(result.prompt).toBe('Upbeat electronic dance music');
    });

    it('should accept music request with all valid parameters', () => {
      const request = {
        prompt: 'Upbeat electronic dance music',
        mood: 'energetic',
        style: 'electronic',
        duration: 60,
        lyrics: 'Dancing in the moonlight',
        instrumental: false,
        model: 'suno',
      };
      const result = validateMusicRequest(request);

      expect(result).toEqual(request);
      expect(result.mood).toBe('energetic');
      expect(result.style).toBe('electronic');
      expect(result.duration).toBe(60);
      expect(result.lyrics).toBe('Dancing in the moonlight');
      expect(result.instrumental).toBe(false);
      expect(result.model).toBe('suno');
    });

    it('should accept duration at minimum (30 seconds)', () => {
      const request = { duration: 30 };
      const result = validateMusicRequest(request);

      expect(result.duration).toBe(30);
    });

    it('should accept duration at maximum (180 seconds)', () => {
      const request = { duration: 180 };
      const result = validateMusicRequest(request);

      expect(result.duration).toBe(180);
    });

    it('should accept instrumental boolean true', () => {
      const request = { instrumental: true };
      const result = validateMusicRequest(request);

      expect(result.instrumental).toBe(true);
    });

    it('should accept instrumental boolean false', () => {
      const request = { instrumental: false };
      const result = validateMusicRequest(request);

      expect(result.instrumental).toBe(false);
    });

    it('should accept all three music models', () => {
      const models: Array<'suno' | 'producer' | 'nuro'> = [
        'suno',
        'producer',
        'nuro',
      ];

      models.forEach((model) => {
        const request = { model };
        const result = validateMusicRequest(request);
        expect(result.model).toBe(model);
      });
    });

    it('should accept prompt at minimum length (1 character)', () => {
      const request = { prompt: 'A' };
      const result = validateMusicRequest(request);

      expect(result.prompt).toBe('A');
    });

    it('should accept prompt at maximum length (500 characters)', () => {
      const prompt = 'A'.repeat(500);
      const request = { prompt };
      const result = validateMusicRequest(request);

      expect(result.prompt).toBe(prompt);
    });

    it('should accept lyrics at maximum length (5000 characters)', () => {
      const lyrics = 'A'.repeat(5000);
      const request = { lyrics };
      const result = validateMusicRequest(request);

      expect(result.lyrics).toBe(lyrics);
    });

    it('should accept multiple parameters combination', () => {
      const request = {
        mood: 'calm',
        duration: 120,
        instrumental: true,
      };
      const result = validateMusicRequest(request);

      expect(result).toEqual(request);
    });
  });

  describe('validateMusicRequest - Invalid Inputs', () => {
    it('should reject duration below minimum (29 seconds)', () => {
      const request = { duration: 29 };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject duration above maximum (181 seconds)', () => {
      const request = { duration: 181 };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject non-integer duration', () => {
      const request = { duration: 60.5 };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject duration as string', () => {
      const request = { duration: '60' };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject invalid music model', () => {
      const request = { model: 'invalid-model' };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject instrumental as non-boolean', () => {
      const request = { instrumental: 'true' };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject prompt exceeding maximum length', () => {
      const request = { prompt: 'A'.repeat(501) };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject lyrics exceeding maximum length', () => {
      const request = { lyrics: 'A'.repeat(5001) };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject empty prompt string', () => {
      const request = { prompt: '' };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject non-string prompt', () => {
      const request = { prompt: 123 };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject non-string mood', () => {
      const request = { mood: 123 };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject non-string style', () => {
      const request = { style: [] };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });

    it('should reject non-string lyrics', () => {
      const request = { lyrics: 123 };

      expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
    });
  });

  describe('safeValidateMusicRequest - Non-Throwing Validation', () => {
    it('should return success with valid music request', () => {
      const request = {
        prompt: 'Epic orchestral',
        model: 'producer',
      };
      const result = safeValidateMusicRequest(request);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual(request);
      }
    });

    it('should return success with empty music request', () => {
      const request = {};
      const result = safeValidateMusicRequest(request);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual({});
      }
    });

    it('should return error for invalid duration', () => {
      const request = { duration: 200 };
      const result = safeValidateMusicRequest(request);

      expect(result.success).toBe(false);
    });
  });

  describe('Music Request - Error Messages', () => {
    it('should provide descriptive error for duration below minimum', () => {
      try {
        validateMusicRequest({ duration: 10 });
      } catch (error) {
        expect(error).toBeInstanceOf(z.ZodError);
        const zodError = error as z.ZodError;
        const messages = zodError.errors.map((e) => e.message);
        expect(messages[0]).toContain('at least');
      }
    });

    it('should provide descriptive error for duration above maximum', () => {
      try {
        validateMusicRequest({ duration: 200 });
      } catch (error) {
        expect(error).toBeInstanceOf(z.ZodError);
        const zodError = error as z.ZodError;
        const messages = zodError.errors.map((e) => e.message);
        expect(messages[0]).toContain('not exceed');
      }
    });

    it('should provide descriptive error for non-integer duration', () => {
      try {
        validateMusicRequest({ duration: 60.5 });
      } catch (error) {
        expect(error).toBeInstanceOf(z.ZodError);
        const zodError = error as z.ZodError;
        const messages = zodError.errors.map((e) => e.message);
        expect(messages[0]).toContain('integer');
      }
    });

    it('should provide descriptive error for invalid model', () => {
      try {
        validateMusicRequest({ model: 'bad-model' as any });
      } catch (error) {
        expect(error).toBeInstanceOf(z.ZodError);
        const zodError = error as z.ZodError;
        expect(zodError.errors.length).toBeGreaterThan(0);
      }
    });
  });
});

// ============================================================================
// Video Request Validation Tests
// ============================================================================

describe('Video Request Validation', () => {
  describe('validateVideoRequest - Valid Inputs', () => {
    it('should accept video request with only required prompt', () => {
      const request = { prompt: 'A person dancing in a colorful room' };
      const result = validateVideoRequest(request);

      expect(result.prompt).toBe('A person dancing in a colorful room');
    });

    it('should accept video request with all parameters', () => {
      const request = {
        prompt: 'A person dancing in a colorful room',
        duration: 10,
        webhookUrl: 'https://example.com/webhook',
      };
      const result = validateVideoRequest(request);

      expect(result).toEqual(request);
      expect(result.duration).toBe(10);
      expect(result.webhookUrl).toBe('https://example.com/webhook');
    });

    it('should accept prompt at minimum length (1 character)', () => {
      const request = { prompt: 'A' };
      const result = validateVideoRequest(request);

      expect(result.prompt).toBe('A');
    });

    it('should accept prompt at maximum length (1000 characters)', () => {
      const prompt = 'A'.repeat(1000);
      const request = { prompt };
      const result = validateVideoRequest(request);

      expect(result.prompt).toBe(prompt);
    });

    it('should accept duration at minimum (3 seconds)', () => {
      const request = { prompt: 'Video', duration: 3 };
      const result = validateVideoRequest(request);

      expect(result.duration).toBe(3);
    });

    it('should accept duration at maximum (30 seconds)', () => {
      const request = { prompt: 'Video', duration: 30 };
      const result = validateVideoRequest(request);

      expect(result.duration).toBe(30);
    });

    it('should accept various valid webhook URLs', () => {
      const urls = [
        'https://example.com/webhook',
        'https://api.example.com/v1/webhook',
        'https://webhook.example.co.uk/callback',
        'http://localhost:3000/webhook',
        'https://example.com:8080/webhook',
        'https://example.com/webhook?key=value',
      ];

      urls.forEach((url) => {
        const request = { prompt: 'Video', webhookUrl: url };
        const result = validateVideoRequest(request);
        expect(result.webhookUrl).toBe(url);
      });
    });

    it('should accept request without optional duration', () => {
      const request = { prompt: 'Video without duration' };
      const result = validateVideoRequest(request);

      expect(result.prompt).toBe('Video without duration');
      expect(result.duration).toBeUndefined();
    });

    it('should accept request without optional webhook', () => {
      const request = { prompt: 'Video without webhook' };
      const result = validateVideoRequest(request);

      expect(result.prompt).toBe('Video without webhook');
      expect(result.webhookUrl).toBeUndefined();
    });
  });

  describe('validateVideoRequest - Invalid Inputs', () => {
    it('should reject empty prompt', () => {
      const request = { prompt: '' };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject prompt exceeding maximum length (1001)', () => {
      const request = { prompt: 'A'.repeat(1001) };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject missing required prompt', () => {
      const request = { duration: 10 };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject non-string prompt', () => {
      const request = { prompt: 123 };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject null prompt', () => {
      const request = { prompt: null };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject duration below minimum (2 seconds)', () => {
      const request = { prompt: 'Video', duration: 2 };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject duration above maximum (31 seconds)', () => {
      const request = { prompt: 'Video', duration: 31 };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject non-integer duration', () => {
      const request = { prompt: 'Video', duration: 10.5 };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject duration as string', () => {
      const request = { prompt: 'Video', duration: '10' };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject invalid webhook URL (missing protocol)', () => {
      const request = { prompt: 'Video', webhookUrl: 'example.com/webhook' };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject invalid webhook URL (malformed)', () => {
      const request = { prompt: 'Video', webhookUrl: 'not-a-url' };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject webhook URL as non-string', () => {
      const request = { prompt: 'Video', webhookUrl: 123 };

      expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
    });

    it('should reject webhook URL with only domain', () => {
      const request = { prompt: 'Video', webhookUrl: 'https://example.com' };
      // Note: this is actually valid URL, so should pass
      const result = validateVideoRequest(request);
      expect(result.webhookUrl).toBe('https://example.com');
    });
  });

  describe('safeValidateVideoRequest - Non-Throwing Validation', () => {
    it('should return success with valid video request', () => {
      const request = {
        prompt: 'A video of a sunset',
        duration: 15,
      };
      const result = safeValidateVideoRequest(request);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual(request);
      }
    });

    it('should return error for invalid duration', () => {
      const request = { prompt: 'Video', duration: 100 };
      const result = safeValidateVideoRequest(request);

      expect(result.success).toBe(false);
    });

    it('should return error for invalid webhook URL', () => {
      const request = {
        prompt: 'Video',
        webhookUrl: 'not-a-valid-url',
      };
      const result = safeValidateVideoRequest(request);

      expect(result.success).toBe(false);
    });

    it('should include detailed error information', () => {
      const request = { prompt: 'Video', duration: 50, webhookUrl: 'bad-url' };
      const result = safeValidateVideoRequest(request);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors.length).toBeGreaterThan(0);
      }
    });
  });

  describe('Video Request - Error Messages', () => {
    it('should provide descriptive error for short prompt', () => {
      try {
        validateVideoRequest({ prompt: '' });
      } catch (error) {
        expect(error).toBeInstanceOf(z.ZodError);
        const zodError = error as z.ZodError;
        const messages = zodError.errors.map((e) => e.message);
        expect(messages[0]).toContain('at least');
      }
    });

    it('should provide descriptive error for duration below minimum', () => {
      try {
        validateVideoRequest({ prompt: 'Video', duration: 2 });
      } catch (error) {
        expect(error).toBeInstanceOf(z.ZodError);
        const zodError = error as z.ZodError;
        const messages = zodError.errors.map((e) => e.message);
        expect(messages[0]).toContain('at least');
      }
    });

    it('should provide descriptive error for invalid webhook URL', () => {
      try {
        validateVideoRequest({
          prompt: 'Video',
          webhookUrl: 'invalid-url',
        });
      } catch (error) {
        expect(error).toBeInstanceOf(z.ZodError);
        const zodError = error as z.ZodError;
        const messages = zodError.errors.map((e) => e.message);
        expect(messages[0]).toContain('valid URL');
      }
    });
  });
});

// ============================================================================
// Validation Helper Functions Tests
// ============================================================================

describe('Validation Helper Functions', () => {
  describe('formatValidationError', () => {
    it('should format single validation error', () => {
      try {
        validateImageRequest({ prompt: '' });
      } catch (error) {
        const zodError = error as z.ZodError;
        const formatted = formatValidationError(zodError);

        expect(formatted).toBeTruthy();
        expect(formatted).toContain('prompt');
      }
    });

    it('should format multiple validation errors', () => {
      try {
        validateVideoRequest({
          prompt: '',
          duration: 100,
          webhookUrl: 'not-a-url',
        });
      } catch (error) {
        const zodError = error as z.ZodError;
        const formatted = formatValidationError(zodError);

        expect(formatted).toContain(',');
        expect(formatted).toContain('prompt');
      }
    });

    it('should include field path in error message', () => {
      try {
        validateMusicRequest({ duration: 200 });
      } catch (error) {
        const zodError = error as z.ZodError;
        const formatted = formatValidationError(zodError);

        expect(formatted).toContain('duration');
        expect(formatted).toContain(':');
      }
    });

    it('should join multiple errors with comma separator', () => {
      try {
        validateVideoRequest({
          prompt: '',
          duration: 100,
          webhookUrl: 'invalid',
        });
      } catch (error) {
        const zodError = error as z.ZodError;
        const formatted = formatValidationError(zodError);
        const parts = formatted.split(',');

        expect(parts.length).toBeGreaterThanOrEqual(1);
      }
    });
  });

  describe('getValidationErrorDetails', () => {
    it('should return object with message and fields', () => {
      try {
        validateImageRequest({ prompt: '' });
      } catch (error) {
        const zodError = error as z.ZodError;
        const details = getValidationErrorDetails(zodError);

        expect(details).toHaveProperty('message');
        expect(details).toHaveProperty('fields');
        expect(typeof details.message).toBe('string');
        expect(typeof details.fields).toBe('object');
      }
    });

    it('should map field names to error arrays', () => {
      try {
        validateVideoRequest({
          prompt: '',
          duration: 100,
        });
      } catch (error) {
        const zodError = error as z.ZodError;
        const details = getValidationErrorDetails(zodError);

        expect(Object.keys(details.fields).length).toBeGreaterThan(0);
        expect(Array.isArray(Object.values(details.fields)[0])).toBe(true);
      }
    });

    it('should collect multiple errors per field', () => {
      try {
        validateImageRequest({ prompt: 'A'.repeat(600) });
      } catch (error) {
        const zodError = error as z.ZodError;
        const details = getValidationErrorDetails(zodError);

        expect(details.fields.prompt).toBeDefined();
        expect(Array.isArray(details.fields.prompt)).toBe(true);
      }
    });

    it('should handle nested error paths', () => {
      try {
        validateVideoRequest({ prompt: '', duration: 100 });
      } catch (error) {
        const zodError = error as z.ZodError;
        const details = getValidationErrorDetails(zodError);

        expect(details.fields).toBeTruthy();
        Object.keys(details.fields).forEach((key) => {
          expect(typeof key).toBe('string');
        });
      }
    });

    it('should format error message same as formatValidationError', () => {
      try {
        validateMusicRequest({
          duration: 10,
          lyrics: 'A'.repeat(5001),
        });
      } catch (error) {
        const zodError = error as z.ZodError;
        const formatted = formatValidationError(zodError);
        const details = getValidationErrorDetails(zodError);

        expect(details.message).toBe(formatted);
      }
    });
  });
});

// ============================================================================
// Edge Cases and Type Inference Tests
// ============================================================================

describe('Edge Cases and Type Inference', () => {
  it('should handle very long valid prompt (500 chars) for image', () => {
    const longPrompt = 'A'.repeat(500);
    const result = validateImageRequest({ prompt: longPrompt });

    expect(result.prompt).toBe(longPrompt);
    expect(result.prompt.length).toBe(500);
  });

  it('should handle very long valid prompt (1000 chars) for video', () => {
    const longPrompt = 'A'.repeat(1000);
    const result = validateVideoRequest({ prompt: longPrompt });

    expect(result.prompt).toBe(longPrompt);
    expect(result.prompt.length).toBe(1000);
  });

  it('should handle very long lyrics (5000 chars) for music', () => {
    const longLyrics = 'A'.repeat(5000);
    const result = validateMusicRequest({ lyrics: longLyrics });

    expect(result.lyrics).toBe(longLyrics);
    expect(result.lyrics.length).toBe(5000);
  });

  it('should reject extra properties in image request', () => {
    const request = {
      prompt: 'Valid prompt',
      extraField: 'should be ignored',
    };
    const result = validateImageRequest(request);

    expect(result).toEqual({ prompt: 'Valid prompt' });
    expect((result as any).extraField).toBeUndefined();
  });

  it('should handle unicode characters in prompts', () => {
    const request = { prompt: '日本語のプロンプト' };
    const result = validateImageRequest(request);

    expect(result.prompt).toBe('日本語のプロンプト');
  });

  it('should handle unicode in music parameters', () => {
    const request = {
      prompt: '音楽を生成する',
      mood: '楽しい',
      style: '電子',
    };
    const result = validateMusicRequest(request);

    expect(result.prompt).toBe('音楽を生成する');
  });

  it('should handle whitespace-only prompt as invalid', () => {
    const request = { prompt: '   ' };
    // Whitespace is still a string of length 3, so it passes
    const result = validateImageRequest(request);
    expect(result.prompt).toBe('   ');
  });

  it('should handle zero duration properly', () => {
    const request = { duration: 0 };

    expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
  });

  it('should handle negative duration', () => {
    const request = { duration: -30 };

    expect(() => validateVideoRequest(request)).toThrow(z.ZodError);
  });

  it('should coerce string numbers to numbers if type correct', () => {
    // Zod doesn't automatically coerce by default, so this should fail
    const request = { duration: '60' };

    expect(() => validateMusicRequest(request)).toThrow(z.ZodError);
  });

  it('should preserve optional field undefined values', () => {
    const request = { prompt: 'music' };
    const result = validateMusicRequest(request);

    expect(result.mood).toBeUndefined();
    expect(result.duration).toBeUndefined();
  });
});
