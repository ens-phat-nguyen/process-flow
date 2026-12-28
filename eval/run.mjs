// How well does an AI do the job with the skill? Each case is given to an AI in an empty folder that holds only the
// skill and the case's files; scripts check the page, and a second AI judges it. `npm run eval -- --help`.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { pageData, runChecks } from './checks.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const CASES = join(HERE, 'cases');

const HELP = `npm run eval -- [options]
  --case a,b          only these cases (default: all)
  --runs N            runs for each case (default 1)
  --model NAME        model for the runs and the judge (default claude-sonnet-5-6)
  --effort LEVEL      effort (default medium)
  --compare REF|DIR   also run another version of the skill: a git tag such as v1.3.0, or a folder
  --jobs N            runs at the same time (default 3)
  --timeout MINUTES   time limit for one run (default 15)
  --ai "COMMAND"      use this command instead of claude (see eval/README.md)
  --no-judge          script checks only
  --recheck FOLDER    run the script checks again on a results folder; no AI
  --rejudge           with --recheck: also ask the second AI about saved pages it has no verdict on
  Cases: ${readdirSync(CASES).join(', ')}`;

const { values: opt } = parseArgs({
  options: {
    case: { type: 'string' },
    runs: { type: 'string', default: '1' },
    model: { type: 'string', default: 'claude-sonnet-5-6' },
    effort: { type: 'string', default: 'medium' },
    compare: { type: 'string' },
    jobs: { type: 'string', default: '3' },
    timeout: { type: 'string', default: '15' },
    ai: { type: 'string', default: process.env.EVAL_AI },
    'no-judge': { type: 'boolean', default: false },
    recheck: { type: 'string' },
    rejudge: { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
});

const stop = (text, code = 1) => {
  console.log(text);
  process.exit(code);
};

const read = (file) => readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));
const filesUnder = (dir) =>
  readdirSync(dir, { recursive: true })
    .map(String)
    .filter((f) => !f.split(/[\\/]/).some((part) => part.startsWith('.')) && statSync(join(dir, f)).isFile())
    .sort();
const versionOf = (skill) => /version:\s*"?([\d.]+)/.exec(read(join(skill, 'SKILL.md')))?.[1] ?? '?';

/** The folder of a skill: a folder as it is, or `skill/` as a git tag or commit has it. */
function skillFolder(from, temp) {
  if (existsSync(from)) return resolve(existsSync(join(from, 'SKILL.md')) ? from : join(from, 'skill'));
  const archive = execFileSync('git', ['archive', from, 'skill'], { cwd: REPO, maxBuffer: 64 * 1024 * 1024 });
  execFileSync('tar', ['-x', '-C', temp], { input: archive });
  return join(temp, 'skill');
}

// ---------- one AI call ----------

/** Runs a command with the prompt on stdin; kills its whole process group at the time limit. */
function call(command, args, { cwd, env, input, shell, onLine, keepOpen }) {
  return new Promise((done) => {
    const child = spawn(command, args, { cwd, env, shell, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    let rest = '';
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {}
    }, Number(opt.timeout) * 60000);
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      out += chunk;
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      lines.forEach((l) => onLine?.(l, child.stdin));
    });
    child.stderr.setEncoding('utf8').on('data', (chunk) => (err += chunk));
    child.stdin.on('error', () => {});
    if (keepOpen) child.stdin.write(input);
    else child.stdin.end(input);
    const end = (error) => {
      clearTimeout(timer);
      done({ out, err, error: late ? `no answer within ${opt.timeout} minutes` : error });
    };
    child.on('error', (e) => end(e.message));
    child.on('close', (code) => end(code ? `ended with code ${code}: ${(err || out).slice(-300)}` : undefined));
  });
}

// Only what signing in needs is kept from the Claude settings of the shell that starts the eval.
function cleanEnv(extra) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^CLAUDE/.test(k) || /^CLAUDE_(CODE_OAUTH_TOKEN|CODE_USE_|CONFIG_DIR)/.test(k)));
  return { ...env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', ...extra };
}

// No user or local settings (so no hooks, plugins, CLAUDE.md), no MCP server, and nothing that is not allowed here.
const claudeArgs = (more) => ['-p', '--model', opt.model, '--effort', opt.effort, '--strict-mcp-config', '--no-session-persistence', '--permission-mode', 'dontAsk', '--output-format', 'stream-json', '--verbose', ...more];

// Shell commands run in the sandbox of the operating system: they write only in the run's folder, reach no network,
// and can read neither the home folder nor this repository. Without a sandbox the run fails instead.
const SANDBOX = JSON.stringify({
  sandbox: { enabled: true, failIfUnavailable: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false, filesystem: { denyRead: [homedir(), REPO] } },
});

/** What claude's log says: the reply, the tokens, and whether anything of the person's own got in. */
function readLog(events) {
  const init = events.find((e) => e.subtype === 'init');
  const turns = events.filter((e) => e.type === 'result');
  const result = turns.at(-1);
  const leaks = [];
  if (!init) leaks.push('no start record in the log');
  else {
    if (init.mcp_servers?.length) leaks.push('MCP servers');
    if (init.plugins?.some((p) => p.path !== 'builtin')) leaks.push('plugins');
    if (init.memory_paths && Object.keys(init.memory_paths).length) leaks.push('memory');
  }
  if (events.some((e) => e.subtype?.startsWith('hook_'))) leaks.push('hooks');
  // modelUsage counts every turn and every call of the session.
  const used = Object.values(result?.modelUsage ?? {});
  const sum = (...keys) => used.reduce((n, m) => n + keys.reduce((a, k) => a + (m[k] ?? 0), 0), 0);
  return {
    replies: turns.map((t) => t.result ?? ''),
    tokensRead: used.length ? sum('inputTokens', 'cacheCreationInputTokens', 'cacheReadInputTokens') : null,
    tokensWritten: used.length ? sum('outputTokens') : null,
    denied: turns.reduce((n, t) => n + (t.permission_denials?.length ?? 0), 0),
    failed: !result || result.is_error ? (result?.result ?? 'no result in the log') : leaks.length ? `not isolated: ${leaks.join(', ')}` : undefined,
  };
}

// One request. When the AI asks its questions and builds nothing, the case's one follow-up is said once, if it has one.
async function runAI(folder, request, followup, skill) {
  const started = Date.now();
  const seconds = () => Math.round((Date.now() - started) / 100) / 10;
  if (opt.ai) {
    const place = join(folder, '.agents', 'skills', 'process-flow');
    cpSync(skill, place, { recursive: true });
    const env = { ...process.env, EVAL_ROLE: 'run', EVAL_MODEL: opt.model, EVAL_EFFORT: opt.effort, EVAL_SKILL_DIR: place };
    const ask = (input) => call(opt.ai, [], { cwd: folder, env, input, shell: true });
    const page = () => filesUnder(folder).some((f) => f.endsWith('.html') && pageData(read(join(folder, f))));
    const first = await ask(request);
    const replies = [first.out];
    let log = first.out + first.err;
    let failed = first.error;
    if (!failed && followup && !page()) {
      // A command has no memory, so the second call gets the whole talk.
      const second = await ask(`${request}\n\nYou answered:\n${first.out}\n\nThe person replies:\n${followup}`);
      replies.push(second.out);
      log += second.out + second.err;
      failed = second.error;
    }
    return { replies, log, failed, seconds: seconds(), pageSeconds: page() ? seconds() : null, tokensRead: null, tokensWritten: null, toolProblems: null, denied: null };
  }
  const place = join(folder, '.claude', 'skills', 'process-flow');
  cpSync(skill, place, { recursive: true });
  const events = [];
  const toolRuns = new Set();
  let pageSeconds = null;
  let toolProblems = 0;
  let asked = false;
  const say = (text) => `${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`;
  const r = await call('claude', claudeArgs(['--input-format', 'stream-json', '--setting-sources', 'project', '--tools', 'Read,Write,Edit,Glob,Grep,Bash,Skill', '--allowedTools', 'Skill', 'Edit(./**)', 'Bash', '--settings', SANDBOX]), {
    cwd: folder,
    env: cleanEnv(),
    input: say(request),
    keepOpen: true,
    onLine: (line, stdin) => {
      let e;
      try {
        e = JSON.parse(line);
      } catch {
        return;
      }
      events.push(e);
      if (e.type === 'result') {
        if (!asked && followup && pageSeconds === null && !e.is_error) stdin.write(say(followup));
        else stdin.end();
        asked = true;
      }
      for (const part of Array.isArray(e.message?.content) ? e.message.content : []) {
        if (part.type === 'tool_use' && /flow\.(mjs|py)/.test(part.input?.command ?? '')) toolRuns.add(part.id);
        if (part.type !== 'tool_result' || !toolRuns.has(part.tool_use_id)) continue;
        const said = JSON.stringify(part.content);
        if (/\d+ problem\(s\)|is not valid JSON/.test(said)) toolProblems++;
        if (pageSeconds === null && /Wrote [^"]*\.html/.test(said)) pageSeconds = seconds();
      }
    },
  });
  const got = readLog(events);
  return { ...got, failed: r.error ?? got.failed, log: r.out + r.err, seconds: seconds(), pageSeconds, toolProblems };
}

// ---------- the second AI ----------

function judgePrompt(request, files, data, isCode) {
  return `You check a diagram that another AI made from a person's request. You did not make it. You have only what is below.
The diagram is given as data: boxes, the ways between them, and extra tabs.

<request>
${request}
</request>
${files.map(([name, text]) => `<file name="${name}">\n${text}\n</file>`).join('\n')}
<diagram-data>
${JSON.stringify(data, null, 1)}
</diagram-data>

Answer these questions. Report only real faults a reader would be misled by; other wording for the same thing is not a fault.
${isCode ? 'A part of the code that is switched off unless someone turns it on may be left out of the diagram.\n' : ''}
1. invented: is anything in the diagram that the request and files do not say?
2. leftOut: is anything the person said about the work missing? (Material that is clearly not about this work is not missing.)
3. wrongOrder: is anything in the wrong order, or does a way lead to the wrong place?
${isCode ? '4. codeWrong: is anything the diagram says about what the code does wrong? Check defaults of settings, how many tries there are, and what happens on each failure.\n' : ''}
Reply with one JSON object and nothing else: {"invented": [], "leftOut": [], "wrongOrder": []${isCode ? ', "codeWrong": []' : ''}}
Each entry is {"what": "the fault in one sentence", "quote": "the exact words from the request, a file or the diagram data that you rely on"}. Use empty lists when there is no fault.`;
}

async function judge(prompt) {
  const folder = mkdtempSync(join(tmpdir(), 'pf-judge-'));
  try {
    let answer;
    let log;
    if (opt.ai) {
      const r = await call(opt.ai, [], { cwd: folder, env: { ...process.env, EVAL_ROLE: 'judge', EVAL_MODEL: opt.model, EVAL_EFFORT: opt.effort }, input: prompt, shell: true });
      if (r.error) return { error: r.error, log: r.out + r.err };
      [answer, log] = [r.out, r.out];
    } else {
      const events = [];
      const r = await call('claude', claudeArgs(['--setting-sources', '', '--tools', '', '--disable-slash-commands']), {
        cwd: folder,
        env: cleanEnv(),
        input: prompt,
        onLine: (l) => {
          try {
            events.push(JSON.parse(l));
          } catch {}
        },
      });
      const got = readLog(events);
      log = r.out + r.err;
      if (r.error ?? got.failed) return { error: r.error ?? got.failed, log };
      answer = got.replies.at(-1);
    }
    try {
      // A quote of several lines may come with real line breaks inside the string.
      const verdict = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1).replace(/[\n\r\t]+/g, ' '));
      if (!Array.isArray(verdict.invented)) throw new Error();
      return { verdict, log };
    } catch {
      return { error: 'the judge did not answer with the JSON asked for', log };
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The request of a case and the text of its files. */
function given(name) {
  const folder = join(CASES, name, 'files');
  return { request: read(join(CASES, name, 'request.md')), folder, files: existsSync(folder) ? filesUnder(folder).map((f) => [f, read(join(folder, f))]) : [] };
}

async function secondOpinion(out, name, data) {
  const { request, files } = given(name);
  const { log = '', ...judged } = await judge(judgePrompt(request, files, data, name.startsWith('code-')));
  writeFileSync(join(out, 'judge.jsonl'), log);
  return judged;
}

// ---------- one case, checked ----------

/** Script checks on what one run left in its results folder. */
async function check(out, name, skill) {
  const expect = json(join(CASES, name, 'expect.json'));
  const pages = filesUnder(out).filter((f) => f.endsWith('.html')).map((f) => read(join(out, f)));
  const data = pages.map(pageData).filter(Boolean).at(-1) ?? null;
  let problems = [];
  if (data) {
    // The page holds a copy of each file's text, which the tool's check does not take; the data without files is checked.
    const plain = join(out, 'checked-data.json');
    writeFileSync(plain, JSON.stringify(data, (k, v) => (k === 'files' ? undefined : v), 1));
    const said = spawnSync(process.execPath, [join(skill, 'scripts', 'flow.mjs'), 'check', plain], { encoding: 'utf8' });
    if (said.status !== 0) problems = (said.stdout + said.stderr).trim().split('\n').slice(1);
  }
  const reply = existsSync(join(out, 'reply.md')) ? read(join(out, 'reply.md')) : '';
  return { data, checks: runChecks(expect, { data, reply, problems, pages }) };
}

async function one({ name, skill, label, n }, results) {
  const out = join(results, `${name}-${label}-${n}`.replace(/[^\w.-]/g, '_'));
  mkdirSync(out, { recursive: true });
  // Outside the repository, with a name that says nothing about the case.
  const folder = mkdtempSync(join(tmpdir(), 'pf-run-'));
  const run = { case: name, skill: label, version: versionOf(skill), n };
  try {
    const { request, folder: theirs, files } = given(name);
    if (files.length) cpSync(theirs, folder, { recursive: true });
    const next = join(CASES, name, 'followup.md');
    const { replies, log, ...measured } = await runAI(folder, request, existsSync(next) ? read(next) : null, skill);
    Object.assign(run, measured, { turns: replies.length });
    replies.forEach((reply, i) => writeFileSync(join(out, i ? `reply-${i + 1}.md` : 'reply.md'), reply));
    writeFileSync(join(out, 'log.jsonl'), log);
    const made = filesUnder(folder).filter((f) => /\.(html|json)$/.test(f));
    // Oldest first, so that the last page is the newest one.
    made.sort((a, b) => statSync(join(folder, a)).mtimeMs - statSync(join(folder, b)).mtimeMs);
    made.forEach((f, i) => cpSync(join(folder, f), join(out, `${String(i).padStart(2, '0')}-${f.replace(/[\\/]/g, '_')}`)));
    if (!run.failed) {
      const { data, checks } = await check(out, name, skill);
      run.checks = checks;
      if (data && !opt['no-judge']) run.judge = await secondOpinion(out, name, data);
    }
  } catch (e) {
    run.failed = e.message;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  writeFileSync(join(out, 'run.json'), JSON.stringify(run, null, 1) + '\n');
  console.log(`done: ${name} (${label}, run ${n})${run.failed ? ` FAILED: ${run.failed}` : ''}`);
  return run;
}

// ---------- the table ----------

function table(runs) {
  const show = (v) => v ?? '-';
  const thousands = (v) => (v == null ? '-' : `${Math.round(v / 100) / 10}k`);
  const script = (r) => (r.failed ? 'run failed' : `${r.checks.filter((c) => c.ok).length}/${r.checks.length}${r.checks.every((c) => c.ok) ? ' pass' : ' FAIL'}`);
  const second = (r) => {
    if (r.failed || !r.judge) return '-';
    if (r.judge.error) return 'judge failed';
    const found = Object.entries(r.judge.verdict).filter(([, v]) => Array.isArray(v) && v.length);
    return found.length ? found.map(([k, v]) => `${k} ${v.length}`).join(', ') : 'no faults';
  };
  const lines = ['| case | skill | run | script checks | second AI | turns | page after (s) | tokens read | tokens written | tool problems |', '|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of runs) lines.push(`| ${r.case} | ${r.skill} | ${r.n} | ${script(r)} | ${second(r)} | ${show(r.turns)} | ${show(r.pageSeconds)} | ${thousands(r.tokensRead)} | ${thousands(r.tokensWritten)} | ${show(r.toolProblems)} |`);
  const notes = [];
  for (const r of runs) {
    const at = `${r.case} (${r.skill}, run ${r.n})`;
    if (r.failed) notes.push(`- ${at}: run failed: ${r.failed}`);
    for (const c of r.checks ?? []) if (!c.ok) notes.push(`- ${at}: script: ${c.check}: ${c.detail}`);
    if (r.judge?.error) notes.push(`- ${at}: second AI: ${r.judge.error}`);
    for (const [kind, found] of Object.entries(r.judge?.verdict ?? {})) for (const f of Array.isArray(found) ? found : []) notes.push(`- ${at}: second AI, ${kind}: ${f.what} (relies on: "${f.quote}")`);
  }
  return `${lines.join('\n')}\n${notes.length ? `\n${notes.join('\n')}\n` : ''}`;
}

function finish(results, runs, head) {
  const text = `${head}\n\n${table(runs)}`;
  writeFileSync(join(results, 'results.md'), text);
  console.log(`\n${text}\nSaved in ${relative(process.cwd(), results) || '.'}`);
  process.exitCode = runs.some((r) => r.failed || r.checks.some((c) => !c.ok)) ? 1 : 0;
}

// ---------- start ----------

if (opt.help) stop(HELP, 0);
const temp = mkdtempSync(join(tmpdir(), 'pf-skill-'));
process.on('exit', () => rmSync(temp, { recursive: true, force: true }));
const skills = [{ label: 'present', skill: join(REPO, 'skill') }];
if (opt.compare) skills.push({ label: opt.compare.replace(/[\\/]+$/, '').split(/[\\/]/).at(-1), skill: skillFolder(opt.compare, temp) });

if (opt.recheck) {
  const results = resolve(opt.recheck);
  const runs = [];
  for (const dir of readdirSync(results).sort()) {
    const file = join(results, dir, 'run.json');
    if (!existsSync(file)) continue;
    const run = json(file);
    const skill = skills.find((s) => s.label === run.skill)?.skill;
    if (!skill) stop(`Give --compare ${run.skill} again to recheck its runs.`);
    if (!run.failed) {
      const out = join(results, dir);
      const { data, checks } = await check(out, run.case, skill);
      run.checks = checks;
      if (opt.rejudge && data && !run.judge?.verdict) run.judge = await secondOpinion(out, run.case, data);
    }
    writeFileSync(file, JSON.stringify(run, null, 1) + '\n');
    runs.push(run);
  }
  finish(results, runs, `Saved runs, checked again. Skill: present = ${versionOf(join(REPO, 'skill'))}.`);
} else {
  const known = readdirSync(CASES).filter((d) => existsSync(join(CASES, d, 'request.md'))).sort();
  const names = opt.case ? opt.case.split(',') : known;
  const unknown = names.filter((c) => !known.includes(c));
  if (unknown.length) stop(`No such case: ${unknown.join(', ')}. Cases: ${known.join(', ')}`);
  for (const k of ['runs', 'jobs', 'timeout']) if (!(Number(opt[k]) > 0)) stop(`--${k} must be a number above 0.`);
  const todo = skills.flatMap((s) => names.flatMap((name) => Array.from({ length: Number(opt.runs) }, (_, i) => ({ ...s, name, n: i + 1 }))));
  const judges = opt['no-judge'] ? 0 : todo.length;
  console.log(`This will make ${todo.length} AI runs and up to ${judges} judge runs (${todo.length + judges} in all), ${opt.jobs} at a time. They cost tokens.`);
  const started = new Date();
  const results = join(HERE, 'results', started.toISOString().slice(0, 19).replace(/:/g, '-'));
  mkdirSync(results, { recursive: true });
  const runs = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(Number(opt.jobs), todo.length) }, async () => {
      while (next < todo.length) {
        const i = next++;
        runs[i] = await one(todo[i], results);
      }
    }),
  );
  const versions = skills.map((s) => `${s.label} = ${versionOf(s.skill)}`).join(', ');
  finish(results, runs, `${started.toISOString().slice(0, 10)}. Skill: ${versions}. ${opt.ai ? 'AI: a custom command' : `Model: ${opt.model}, effort ${opt.effort}`}.`);
}
