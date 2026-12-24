// Builds the page template of the skill: one HTML file with everything in it and an empty place for the data.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = await build({ entryPoints: ['src/app.tsx'], bundle: true, minify: true, write: false, outdir: 'out', format: 'iife', jsx: 'automatic', charset: 'utf8', metafile: true, legalComments: 'inline', define: { 'process.env.NODE_ENV': '"production"' } });
const file = (ext) => out.outputFiles.find((f) => f.path.endsWith(ext)).text;

// The licence of every package that ends up in the file.
const names = [...new Set(Object.keys(out.metafile.inputs).map((p) => p.match(/node_modules\/((@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean))].sort();
const notices = names.map((name) => {
  const dir = `node_modules/${name}`;
  const pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  let body = readdirSync(dir).filter((f) => /^(licen[cs]e|notice)/i.test(f)).map((f) => readFileSync(`${dir}/${f}`, 'utf8').trim()).join('\n\n');
  // This one ships no licence file. It is part of the React repository and under the same licence.
  if (!body && name === 'react-compiler-runtime') body = readFileSync('node_modules/react/LICENSE', 'utf8').trim();
  if (!body) throw new Error(`no licence text for ${name}`);
  const where = (pkg.repository?.url ?? pkg.repository ?? pkg.homepage ?? `https://www.npmjs.com/package/${name}`).toString().replace(/^git\+/, '');
  return `===== ${name} ${pkg.version} (${pkg.license}) =====\nSource: ${where}\n\n${body}`;
});
const licenses = `Third-party software in this file. Each is used unmodified; its source is available at the address given.\n\n${notices.join('\n\n')}\n`;
writeFileSync('skill/LICENSES.txt', licenses);

// The same notices for the repository, with the one thing the landing page adds: its typeface.
const notice = (own) => `# Third-party notices\n\n## The diagram page (skill/assets/page.html)\n\n\`\`\`text\n${own}\`\`\`\n\n## The landing page typeface (site/fonts)\n\nBe Vietnam Pro, SIL Open Font License 1.1.\n\n\`\`\`text\n${readFileSync('site/fonts/OFL.txt', 'utf8').trim()}\n\`\`\`\n`;

// Neither text may end its own element, or start the comment state that would hide the end.
const inScript = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
// The skill's number, from the one place that holds it. Readers do not see it.
const version = /^  version: "([^"]+)"/m.exec(readFileSync('skill/SKILL.md', 'utf8'))[1];
const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="process-flow ${version}">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<title></title>
<style>${file('.css').replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body>
<div id="root"></div>
<script type="application/json" id="data">null</script>
<script>${inScript(file('.js'))}</script>
<script type="text/plain" id="licenses">${inScript(licenses)}</script>
</body>
</html>
`;
writeFileSync('skill/assets/page.html', html);
console.log('skill/assets/page.html', Buffer.byteLength(html), 'bytes;', names.join(' '));

writeFileSync('THIRD-PARTY-NOTICES.md', notice(licenses));
execFileSync('node', ['scripts/zip.mjs'], { stdio: 'inherit' });
