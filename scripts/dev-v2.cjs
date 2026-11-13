const { loadRootEnv } = require('./root-env.cjs');
const { run } = require('./with-root-env.cjs');
loadRootEnv();
const port = Number(process.env.SO_V2_API_PORT || process.env.PORT || 4100);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid v2 API port.');
// Explicit root/shell configuration wins over the local development fallback.
process.env.PUBLIC_API_BASE_URL ||= `http://localhost:${port}/api/v2`;
run('turbo', ['run', 'dev', 'start:tunnel', '--filter=so-api-v2', '--filter=so-hub-site-v2', '--filter=so-hub-app-v2', '--env-mode=loose', '--ui=stream']);
