// site/process-flow.zip is the skill folder under its own name. `node scripts/zip.mjs` rebuilds it;
// with --check it unpacks the zip and fails when it no longer holds exactly what is in skill/.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const zip = resolve('site/process-flow.zip');
const wanted = (path) => !/__pycache__|\.DS_Store/.test(path);
const files = (dir) => readdirSync(dir, { recursive: true }).map(String).filter((f) => wanted(f) && statSync(join(dir, f)).isFile()).sort();
const temp = mkdtempSync(join(tmpdir(), 'process-flow-'));
try {
  if (process.argv.includes('--check')) {
    execFileSync('unzip', ['-q', zip, '-d', temp]);
    const inside = join(temp, 'process-flow');
    const a = files('skill');
    const b = files(inside);
    const differ = [...new Set([...a, ...b])].filter((f) => !a.includes(f) || !b.includes(f) || !readFileSync(join('skill', f)).equals(readFileSync(join(inside, f))));
    if (differ.length || readdirSync(temp).length !== 1) throw new Error(`site/process-flow.zip does not match skill/: ${differ.join(', ')}. Run: npm run zip`);
    console.log(`site/process-flow.zip matches skill/ (${a.length} files)`);
  } else {
    cpSync('skill', join(temp, 'process-flow'), { recursive: true, filter: wanted });
    rmSync(zip, { force: true });
    execFileSync('zip', ['-rqX', zip, 'process-flow'], { cwd: temp });
    console.log('site/process-flow.zip', statSync(zip).size, 'bytes');
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
