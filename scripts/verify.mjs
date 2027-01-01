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

const entries = { CONTENT: './.fixtures/content' };
// The builds and the type check all write to .astro, so they take turns. Everything else runs beside them.
const inTurn = async () => {
  const real = await run('build and site check', 'npm run -s build && npm run -s check:dist');
  const full = await run('build with test entries', 'node tests/make-fixtures.mjs && npm run -s build && node scripts/check-dist.mjs .fixtures/dist --test-entries', entries);
  const rest = [run('type check', 'npm run -s check')];
  if (real && full) rest.push(run('browser tests', 'npx playwright test'));
  return [real, full, ...(await Promise.all(rest))];
};
const results = (await Promise.all([run('safety check', 'npm run -s check:content'), run('rule tests', 'npm run -s test:rules'), inTurn()])).flat();
process.exit(results.every(Boolean) ? 0 : 1);
