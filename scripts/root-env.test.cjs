const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parseEnv } = require('node:util');
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'so-root-env-'));
  fs.mkdirSync(path.join(root, 'scripts'));
  for (const name of ['root-env.cjs', 'with-root-env.cjs', 'link-root-env.cjs', 'dev-v2.cjs']) fs.copyFileSync(path.join(__dirname, name), path.join(root, 'scripts', name));
  return root;
}
test('root environment loads from an app directory, respects process overrides, and forwards args/exit codes', () => {
  const root = fixture();
  try {
    const app = path.join(root, 'so-api-v2'); fs.mkdirSync(app);
    fs.writeFileSync(path.join(root, '.env'), 'SO_ENV_TEST_VALUE=shared\n');
    const wrapper = path.join(root, 'scripts/with-root-env.cjs');
    const run = (extraEnv, code, ...args) => spawnSync(process.execPath, [wrapper, process.execPath, '-e', code, ...args], { cwd: app, env: { ...process.env, SO_ENV_TEST_VALUE: undefined, ...extraEnv }, encoding: 'utf8' });
    let result = run({}, 'console.log(process.env.SO_ENV_TEST_VALUE)'); assert.equal(result.status, 0); assert.equal(result.stdout.trim(), 'shared');
    result = run({ SO_ENV_TEST_VALUE: 'override' }, 'console.log(process.env.SO_ENV_TEST_VALUE)'); assert.equal(result.stdout.trim(), 'override');
    result = run({}, 'console.log(process.argv[1])', '$(do-not-execute)'); assert.equal(result.stdout.trim(), '$(do-not-execute)');
    assert.equal(run({}, 'process.exit(7)').status, 7);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('project files consolidate without losing the distinct viewer connection, and linking is idempotent', () => {
  const root = fixture();
  try {
    fs.writeFileSync(path.join(root, '.env'), 'MONGODB_URI=shared\nSO_ENV_TEST_VALUE=same\n');
    for (const name of ['so-scheduling', 'so-scheduling-viewer', 'so-api-v2']) fs.mkdirSync(path.join(root, name));
    fs.writeFileSync(path.join(root, 'so-scheduling/.env'), 'MONGODB_URI=shared\nSO_ENV_TEST_VALUE=same\nNEW_SETTING=preserved\n');
    fs.writeFileSync(path.join(root, 'so-scheduling-viewer/.env'), 'MONGODB_URI=viewer-original\n');
    const script = path.join(root, 'scripts/link-root-env.cjs');
    const run = () => spawnSync(process.execPath, [script], { encoding: 'utf8' });
    let result = run(); assert.equal(result.status, 0, result.stderr);
    const env = parseEnv(fs.readFileSync(path.join(root, '.env'), 'utf8'));
    assert.equal(env.MONGODB_URI, 'shared'); assert.equal(env.VIEWER_MONGODB_URI, 'viewer-original'); assert.equal(env.NEW_SETTING, 'preserved');
    for (const name of ['so-scheduling', 'so-scheduling-viewer', 'so-api-v2']) assert.equal(fs.realpathSync(path.join(root, name, '.env')), path.join(root, '.env'));
    assert.equal(parseEnv(fs.readFileSync(path.join(root, 'so-scheduling-viewer/.env.before-root-link'), 'utf8')).MONGODB_URI, 'viewer-original');
    result = run(); assert.equal(result.status, 0, result.stderr);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('unrecognized conflicts stop linking before mutation and never print values', () => {
  const root = fixture();
  try {
    const original = 'SECRET_KEY=global-secret-value\n'; fs.writeFileSync(path.join(root, '.env'), original);
    fs.mkdirSync(path.join(root, 'so-api-v2')); fs.writeFileSync(path.join(root, 'so-api-v2/.env'), 'SECRET_KEY=local-secret-value\n');
    const result = spawnSync(process.execPath, [path.join(root, 'scripts/link-root-env.cjs')], { encoding: 'utf8' });
    assert.equal(result.status, 1); assert.match(result.stderr, /Conflicting SECRET_KEY/); assert.doesNotMatch(result.stderr, /global-secret-value|local-secret-value/);
    assert.equal(fs.readFileSync(path.join(root, '.env'), 'utf8'), original); assert.equal(fs.lstatSync(path.join(root, 'so-api-v2/.env')).isSymbolicLink(), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('v2 startup respects the shared site URL and derives the fallback from the API port', () => {
  const root = fixture();
  try {
    const bin = path.join(root, 'bin'); fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'turbo'), '#!' + process.execPath + '\nconsole.log(JSON.stringify({url: process.env.PUBLIC_API_BASE_URL, args: process.argv.slice(2)}));\n', { mode: 0o755 });
    const run = () => spawnSync(process.execPath, [path.join(root, 'scripts/dev-v2.cjs')], { env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH, PUBLIC_API_BASE_URL: undefined, SO_V2_API_PORT: undefined }, encoding: 'utf8' });
    fs.writeFileSync(path.join(root, '.env'), 'SO_V2_API_PORT=4202\nPUBLIC_API_BASE_URL=https://api.example.test/api/v2\n');
    let result = run(); assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).url, 'https://api.example.test/api/v2');
    fs.writeFileSync(path.join(root, '.env'), 'SO_V2_API_PORT=4202\n');
    result = run(); assert.equal(result.status, 0, result.stderr); const value = JSON.parse(result.stdout); assert.equal(value.url, 'http://localhost:4202/api/v2'); assert.ok(value.args.includes('start:tunnel')); assert.ok(value.args.includes('--env-mode=loose'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
