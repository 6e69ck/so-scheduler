const { spawn } = require('node:child_process');
const { loadRootEnv } = require('./root-env.cjs');
function run(command, args = []) {
  loadRootEnv();
  if (!command) throw new Error('Expected a command to run with the shared root environment.');
  const child = spawn(command, args, { stdio: 'inherit', env: process.env, shell: process.platform === 'win32' });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('error', (error) => { console.error(`Could not start ${command}: ${error.message}`); process.exitCode = 1; });
  child.on('exit', (code, signal) => process.exit(code ?? (signal === 'SIGINT' ? 130 : 1)));
  return child;
}
if (require.main === module) run(process.argv[2], process.argv.slice(3));
module.exports = { run };
