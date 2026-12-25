// Runs every check. Independent ones run side by side; nothing is skipped if one fails.
import { spawn } from 'node:child_process';

const run = (name, command, env = {}) =>
  new Promise((done) => {
    const start = Date.now();
    let out = '';
    const p = spawn(command, { shell: true, env: { ...process.env, ...env } });
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      console.log(`${code ? 'FAIL' : 'ok  '} ${name} (${((Date.now() - start) / 1000).toFixed(1)}s)`);
      if (code) console.log(out.slice(-6000));
      done(code === 0);
    });
  });

const results = await Promise.all([
  run('safety check', 'npm run -s check:content'),
  run('rule tests', 'npm run -s test:rules'),
  run('build and site check', 'npm run -s build && npm run -s check:dist'),
  run('build with test entries', 'node tests/make-fixtures.mjs && npm run -s build && node scripts/check-dist.mjs .fixtures/dist', { FIXTURES: '1' }),
]);
// The type check writes to .astro like the builds do, so it waits for them. It is independent of the browser tests.
results.push(...(results[2] && results[3]
  ? await Promise.all([run('type check', 'npm run -s check'), run('browser tests', 'npx playwright test')])
  : [await run('type check', 'npm run -s check')]));
process.exit(results.every(Boolean) ? 0 : 1);
