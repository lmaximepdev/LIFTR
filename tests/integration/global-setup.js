/* Récupère l'URL et les clés de la stack locale (clés de démonstration locales, pas des secrets). */
const { execSync } = require('node:child_process');

module.exports = async () => {
  if (process.env.LIFTR_TEST_SUPABASE_URL) return;
  let status;
  try {
    status = JSON.parse(execSync('npx supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  } catch {
    throw new Error('Supabase local stack not running. Start it with `npx supabase start` before `npm run test:integration`.');
  }
  process.env.LIFTR_TEST_SUPABASE_URL = status.API_URL;
  process.env.LIFTR_TEST_PUBLISHABLE_KEY = status.PUBLISHABLE_KEY || status.ANON_KEY;
  process.env.LIFTR_TEST_SECRET_KEY = status.SECRET_KEY || status.SERVICE_ROLE_KEY;
  process.env.LIFTR_TEST_DB_URL = status.DB_URL;
};
