const nextJest = require('next/jest');

// Ask Next.js to load the same config/env files that the application uses in production.
const createJestConfig = nextJest({ dir: './' });

/** @type {import('jest').Config} */
const customJestConfig = {
  moduleDirectories: ['node_modules', '<rootDir>/'],
  testEnvironment: 'jest-environment-jsdom',
  setupFilesAfterEnv: ['<rootDir>/src/test/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: [
    'src/features/service-worker-demo/**/*.{ts,tsx}',
    'src/views/home/**/*.{ts,tsx}',
    'src/app/api/demo-feed/**/*.ts',
    'src/app/manifest.ts',
    '!src/**/*.d.ts',
    '!src/**/*.test.{ts,tsx}',
    '!src/views/home/index.ts',
  ],
};

module.exports = createJestConfig(customJestConfig);
