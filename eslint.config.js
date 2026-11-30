// Configuration ESLint officielle Expo (format « flat config »).
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'dist-check/*', '.expo/*', 'supabase/functions/**', 'src/types/database.ts', 'coverage/*'],
  },
  {
    // Scripts Node (génération de données, icônes, démo).
    files: ['scripts/**', '*.config.js', 'tests/integration/global-setup.js'],
    languageOptions: { globals: { require: 'readonly', module: 'writable', process: 'readonly', __dirname: 'readonly', console: 'readonly' } },
  },
]);
