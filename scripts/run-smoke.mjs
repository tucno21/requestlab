import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as fs from 'node:fs';
import * as path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const tmpDir = path.join(root, '.smoke-build');
const smokeFiles = ['smoke-import.ts', 'smoke-runner.ts', 'smoke-response.ts', 'smoke-phase10.ts', 'smoke-scripts.ts'];

// Compile each smoke test to CJS in a temp folder, then run it with node.
fs.rmSync(tmpDir, { recursive: true, force: true });
fs.mkdirSync(tmpDir, { recursive: true });

// Copy test fixtures next to the compiled smoke tests (they load via __dirname).
const fixturesSrc = path.join(root, 'test', 'fixtures');
if (fs.existsSync(fixturesSrc)) {
  fs.cpSync(fixturesSrc, path.join(tmpDir, 'fixtures'), { recursive: true });
}

const results = [];
for (const file of smokeFiles) {
  const src = path.join(root, 'test', file);
  if (!fs.existsSync(src)) {
    console.log(`SKIP  ${file} (missing)`);
    continue;
  }
  const out = path.join(tmpDir, file.replace(/\.ts$/, '.cjs'));
  await build({
    entryPoints: [src],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    external: ['vscode', 'fsevents'],
    outfile: out,
    logLevel: 'silent'
  });

  const res = await new Promise((resolve) => {
    const child = spawn(process.execPath, [out], { stdio: ['ignore', 'pipe', 'pipe'] });
    let outLog = '';
    child.stdout.on('data', (d) => (outLog += d.toString()));
    child.stderr.on('data', (d) => (outLog += d.toString()));
    child.on('close', (code) => resolve({ file, code, outLog }));
  });
  results.push(res);
  if (res.code !== 0) {
    console.log(`FAIL  ${res.file} (exit ${res.code})`);
    console.log(res.outLog.split('\n').slice(-15).join('\n'));
  } else {
    console.log(`PASS  ${res.file}`);
  }
}

fs.rmSync(tmpDir, { recursive: true, force: true });
const failed = results.filter((r) => r.code !== 0).length;
console.log(`\n${results.length - failed}/${results.length} smoke tests passed.`);
process.exit(failed > 0 ? 1 : 0);
