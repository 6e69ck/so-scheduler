const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');
const { root } = require('./root-env.cjs');
const rootFile = path.join(root, '.env');
const projects = ['so-scheduling', 'so-scheduling-viewer', 'so-hub', 'so-api-v2', 'so-hub-app-v2', 'so-hub-site-v2'];
function linkRootEnv() {
  if (!fs.existsSync(rootFile)) throw new Error('Create the shared root .env first.');
  const shared = parseEnv(fs.readFileSync(rootFile, 'utf8'));
  const additions = {};
  // Preserve the viewer's existing connection while consolidating its configuration.
  const aliases = { 'so-scheduling-viewer': { MONGODB_URI: 'VIEWER_MONGODB_URI' } };
  const plan = [];
  for (const project of projects) {
    const file = path.join(root, project, '.env');
    if (!fs.existsSync(path.dirname(file))) continue;
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink() && fs.realpathSync(file) === fs.realpathSync(rootFile)) continue;
    if (stat) {
      const local = parseEnv(fs.readFileSync(file, 'utf8'));
      for (const [key, value] of Object.entries(local)) {
        if (shared[key] === value || additions[key] === value) continue;
        const target = shared[key] === undefined && additions[key] === undefined ? key : aliases[project]?.[key];
        if (!target || (shared[target] !== undefined && shared[target] !== value) || (additions[target] !== undefined && additions[target] !== value)) throw new Error(`Conflicting ${key} in ${project}; resolve it in the root .env before linking. No values were printed.`);
        additions[target] = value;
      }
      const backup = `${file}.before-root-link`;
      if (fs.existsSync(backup)) throw new Error(`Backup already exists for ${project}; check it before retrying.`);
    }
    plan.push({ file, stat });
  }
  if (Object.keys(additions).length) {
    const quote = (value) => { const encoded = JSON.stringify(value); if (parseEnv(`VALUE=${encoded}`).VALUE !== value) throw new Error('An environment value needs manual migration; no values were printed.'); return encoded; };
    fs.appendFileSync(rootFile, '\n# Values consolidated from project environment files\n' + Object.entries(additions).map(([key, value]) => `${key}=${quote(value)}`).join('\n') + '\n');
  }
  for (const { file, stat } of plan) {
    if (stat) fs.renameSync(file, `${file}.before-root-link`);
    fs.symlinkSync(path.relative(path.dirname(file), rootFile), file);
    console.log(`Linked ${path.relative(root, file)} to the shared root .env`);
  }
}
if (require.main === module) { try { linkRootEnv(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
module.exports = { linkRootEnv };
