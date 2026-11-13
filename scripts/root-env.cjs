const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const root = resolve(__dirname, '..');
function loadRootEnv() {
  const file = resolve(root, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
  return file;
}
module.exports = { root, loadRootEnv };
