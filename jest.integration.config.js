/**
 * Tests d'intégration : scénarios réels contre la stack Supabase locale
 * (`npx supabase start`). Auth, RLS, RPC, Storage.
 */
module.exports = {
  displayName: 'integration',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/integration/**/*.test.ts'],
  transform: { '^.+\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }] },
  transformIgnorePatterns: ['node_modules/(?!(@supabase)/)'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  globalSetup: '<rootDir>/tests/integration/global-setup.js',
  testTimeout: 60000,
  maxWorkers: 1,
};
