import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    // Test environment
    environment: 'node',

    // Test discovery patterns
    include: ['tests/**/*.test.ts'],
    exclude: ['node_modules', 'dist', '.netlify', 'SpecTree'],

    // Coverage configuration
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      include: ['netlify/functions/**/*.ts'],
      exclude: [
        'netlify/functions/**/*.test.ts',
        'netlify/functions/shared/types.ts',
        'node_modules',
        'dist'
      ],
      // Thresholds for coverage enforcement
      statements: 80,
      branches: 75,
      functions: 80,
      lines: 80,
      all: true,
      reportsDirectory: './coverage'
    },

    // Reporter configuration
    reporters: ['default'],

    // Global test setup
    globals: true,

    // Mock configuration
    mockReset: true,
    restoreMocks: true,
    clearMocks: true,

    // Timeout configuration
    testTimeout: 10000,
    hookTimeout: 10000,

    // Retry failed tests
    retry: 0,

    // Isolate test environment for each test file
    isolate: true,
  },

  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, './netlify/functions/shared'),
      '@functions': path.resolve(__dirname, './netlify/functions'),
      '@tests': path.resolve(__dirname, './tests'),
    },
  },
});
