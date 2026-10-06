#!/usr/bin/env node
// issue-tracker: issues/{pending,in-progress,done}/ 아래 이슈 파일을 만들고, 옮기고, 점검한다.
// Node 18 이상, 외부 의존성 없음. 사용법: node issue.mjs help
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const STATUSES = ['pending', 'in-progress', 'done'];
// 옛 표기. check 가 폴더와 맞는지 볼 때만 인정하고, 새로 쓰는 상태 줄은 폴더 이름(영문)만 쓴다.
const STATUS_ALIASES = { 대기: 'pending', 진행중: 'in-progress', 완료: 'done' };
const STATUS_LINE = /^- 상태:\s*(.*)$/;
const FILE_NAME = /^\d{4}-\d{2}-\d{2}_.+\.md$/;

// 전역 지침 파일(~/.claude/CLAUDE.md, ~/.codex/AGENTS.md)에 넣는 블록. 마커 사이만 이 스크립트가 관리한다.
// install.bat 이 ASCII 만 허용하므로 영문으로 둔다. 자세한 규칙은 SKILL.md 에 있다.
const RULE_START = '<!-- skills:issue-tracker:start -->';
const RULE_END = '<!-- skills:issue-tracker:end -->';
const RULE = [
  RULE_START,
  '## Issue tracking',
  'When you find a defect, security hole, or spec mismatch while working in a project, or the user asks to record, start fixing, or close an issue, follow the `issue-tracker` skill. Issues live in `{project root}/issues/pending|in-progress|done/` and move between those folders as their status changes. Read the skill before writing or moving an issue file.',
  RULE_END,
].join('\n');

const USAGE = `사용법: node issue.mjs <명령> [인자]
  new <요약> [--root DIR] [--date YYYY-MM-DD]    issues/pending/{날짜}_{요약}.md 를 템플릿으로 만든다
  start <파일> [메모]                             in-progress 로 옮기고 상태 줄을 바꾼다
  done <파일> "<커밋 해시>, <YYYY-MM-DD>"          검증 방법·결과를 확인하고 done 으로 옮긴다
  move <파일> <pending|in-progress|done> [메모]   지정한 상태로 옮긴다 (done 은 같은 완료 조건 적용)
  check [--root DIR]                              폴더·상태 줄·중복·완료 기록을 점검한다 (위반이면 종료 코드 1)
  install-rule <파일>                             전역 지침 파일에 마커로 감싼 규칙 블록을 넣는다 (설치기용)
종료 코드: 0 성공, 1 점검 위반, 2 인자·파일 오류`;

function fail(message) {
  console.error(`issue: ${message}`);
  process.exit(2);
}

function parseArgs(argv) {
  const positional = [];
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root' || arg === '--date') {
      if (argv[i + 1] === undefined) fail(`${arg} 뒤에 값이 필요하다`);
      options[arg.slice(2)] = argv[++i];
    } else if (arg.startsWith('--')) {
      fail(`알 수 없는 옵션: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  return { positional, options };
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }).trim();
}
function gitRoot(dir) {
  try {
    return git(dir, 'rev-parse', '--show-toplevel');
  } catch {
    return null;
  }
}
function isTracked(root, relative) {
  try {
    git(root, 'ls-files', '--error-unmatch', '--', relative);
    return true;
  } catch {
    return false;
  }
}
// git 에 넘기는 상대 경로. Windows 의 역슬래시도 슬래시로 바꾼다.
function toGitPath(root, file) {
  return path.relative(root, file).split(path.sep).join('/');
}

function resolveRoot(option) {
  const dir = path.resolve(option ?? process.cwd());
  return gitRoot(dir) ?? dir;
}
function ensureStatusDir(root, status) {
  const dir = path.join(root, 'issues', status);
  fs.mkdirSync(dir, { recursive: true });
  const keep = path.join(dir, '.gitkeep');
  if (!fs.existsSync(keep)) fs.writeFileSync(keep, '');
  return dir;
}
function today() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
// 파일 이름용 요약: 공백은 -, Windows 에서 못 쓰는 문자와 제어 문자는 지우고, 끝의 . 과 - 를 뗀다.
function toSlug(summary) {
  const slug = summary
    .trim()
    .replace(/[<>:"\/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/[.-]+$/g, '');
  if (!slug) fail('요약이 비었다');
  return slug;
}
function template(title, date) {
  return [
    `# ${title}`,
    '',
    '- 상태: pending',
    `- 발견: ${date}, `,
    '- 영역: ',
    '',
    '## 요약',
    '',
    '## 재현',
    '',
    '## 근거',
    '',
    '## 원인',
    '',
    '## 영향',
    '',
    '## 현재 우회',
    '',
    '## 수정안',
    '',
    '## 검증 방법',
    '',
    '## 검증 결과',
    '',
  ].join('\n');
}

function commandNew({ positional, options }) {
  const summary = positional[0] ?? fail('요약이 필요하다');
  const date = options.date ?? today();
  if (!isDate(date)) fail(`유효한 날짜가 아니다: ${date}`);
  const root = resolveRoot(options.root);
  const name = `${date}_${toSlug(summary)}.md`;
  for (const status of STATUSES) {
    const existing = path.join(root, 'issues', status, name);
    if (fs.existsSync(existing)) fail(`이미 있다: ${toGitPath(root, existing)}`);
  }
  for (const status of STATUSES) ensureStatusDir(root, status);
  const file = path.join(root, 'issues', 'pending', name);
  fs.writeFileSync(file, template(summary.trim(), date), { flag: 'wx' });
  console.log(toGitPath(process.cwd(), file));
}

// fixedStatus 가 있으면(start/done) positional = [파일, 메모], 없으면(move) [파일, 상태, 메모]
function commandMove({ positional }, fixedStatus) {
  const file = path.resolve(positional[0] ?? fail('파일이 필요하다'));
  const status = fixedStatus ?? positional[1] ?? fail('상태가 필요하다 (pending | in-progress | done)');
  const memo = fixedStatus ? positional[1] : positional[2];
  if (!STATUSES.includes(status)) fail(`알 수 없는 상태: ${status}`);
  if (!fs.existsSync(file)) fail(`파일이 없다: ${file}`);
  const fromDir = path.dirname(file);
  const issuesDir = path.dirname(fromDir);
  if (!STATUSES.includes(path.basename(fromDir)) || path.basename(issuesDir) !== 'issues') {
    fail(`issues/{pending,in-progress,done}/ 아래 파일이 아니다: ${file}`);
  }
  const root = path.dirname(issuesDir);
  // 검증 실패 시 원본 파일과 Git index 가 그대로 남도록 이동 전에 검사한다.
  const updated = replaceStatusLine(fs.readFileSync(file, 'utf8'), status, memo);
  const target = path.join(ensureStatusDir(root, status), path.basename(file));
  if (target !== file && fs.existsSync(target)) fail(`대상이 이미 있다: ${toGitPath(root, target)}`);
  const tracked = gitRoot(root) !== null && isTracked(root, toGitPath(root, file));
  if (target !== file) {
    try {
      if (tracked) git(root, 'mv', '--', toGitPath(root, file), toGitPath(root, target));
      else fs.renameSync(file, target);
    } catch (error) {
      fail(`옮기지 못했다: ${error.message}`);
    }
  }
  fs.writeFileSync(target, updated);
  if (tracked) git(root, 'add', '--', toGitPath(root, target));
  console.log(`${target === file ? 'updated' : 'moved'}: ${toGitPath(root, file)} -> ${toGitPath(root, target)}`);
}

// 재현 예시의 상태 줄·제목을 메타데이터로 읽지 않도록 fenced code block 을 구분한다.
function parseDocument(text) {
  const lines = text.split(/\r?\n/);
  const statuses = [];
  const sections = new Map();
  let fence = null;
  let section = null;
  for (const [index, line] of lines.entries()) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
        fence = null;
        continue;
      }
    } else if (marker && (marker[1][0] === '~' || !marker[2].includes('`'))) {
      fence = marker[1];
      continue;
    }
    if (!fence) {
      const match = line.match(STATUS_LINE);
      if (match) statuses.push({ index, value: match[1].trim() });
      const heading = line.match(/^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/);
      if (heading) {
        if (heading[1].length <= 2) {
          section = heading[1].length === 2 ? heading[2] : null;
          if (section && !sections.has(section)) sections.set(section, []);
        }
        continue;
      }
    }
    if (section && line.trim()) sections.get(section).push(line);
  }
  return { lines, statuses, sections };
}

function documentErrors(document, status) {
  const { statuses, sections } = document;
  if (statuses.length !== 1) return ["코드 블록 밖의 '- 상태:' 줄이 정확히 하나 있어야 한다"];
  const match = statuses[0].value.match(/^(pending|in-progress|done|대기|진행중|완료)(?:\s*\((.*)\))?$/);
  const errors = [];
  if (!match || (STATUS_ALIASES[match[1]] ?? match[1]) !== status) {
    errors.push(`상태 '${statuses[0].value}' 가 폴더 '${status}' 와 다르거나 형식이 잘못됐다`);
  }
  if (status === 'done') {
    const completion = match?.[2]?.match(/^([0-9a-f]{7,64}),\s*(\d{4}-\d{2}-\d{2})$/i);
    if (!completion || !isDate(completion[2])) errors.push('완료에는 커밋 해시와 유효한 날짜가 필요하다: done (<커밋 해시>, <YYYY-MM-DD>)');
    for (const title of ['검증 방법', '검증 결과']) {
      if (!sections.get(title)?.length) errors.push(`완료에는 '## ${title}' 내용이 필요하다`);
    }
  }
  return errors;
}

function replaceStatusLine(text, status, memo) {
  const document = parseDocument(text);
  if (document.statuses.length !== 1) fail("코드 블록 밖의 '- 상태:' 줄이 정확히 하나 있어야 한다");
  if (memo && /[\r\n]/.test(memo)) fail('메모는 한 줄이어야 한다');
  document.lines[document.statuses[0].index] = `- 상태: ${status}${memo ? ` (${memo})` : ''}`;
  const updated = document.lines.join(text.includes('\r\n') ? '\r\n' : '\n');
  const errors = documentErrors(parseDocument(updated), status);
  if (errors.length) fail(errors.join('\n'));
  return updated;
}

function commandCheck({ options }) {
  const root = resolveRoot(options.root);
  const issues = path.join(root, 'issues');
  if (!fs.existsSync(issues)) fail(`issues/ 가 없다: ${root}`);
  const errors = [];
  const seen = new Map();
  let count = 0;
  for (const status of STATUSES) {
    const dir = path.join(issues, status);
    if (!fs.existsSync(dir)) {
      errors.push(`issues/${status}/: 폴더가 없다`);
      continue;
    }
    for (const name of fs.readdirSync(dir).filter((entry) => entry.endsWith('.md')).sort()) {
      count++;
      const relative = `issues/${status}/${name}`;
      if (!FILE_NAME.test(name)) errors.push(`${relative}: 파일 이름이 YYYY-MM-DD_요약.md 꼴이 아니다`);
      else if (!isDate(name.slice(0, 10))) errors.push(`${relative}: 유효한 날짜가 아니다`);
      if (seen.has(name)) errors.push(`${relative}: ${seen.get(name)} 에도 같은 파일이 있다 (옮기지 않고 복사했다)`);
      seen.set(name, relative);
      const document = parseDocument(fs.readFileSync(path.join(dir, name), 'utf8'));
      for (const error of documentErrors(document, status)) errors.push(`${relative}: ${error}`);
    }
  }
  for (const error of errors) console.log(error);
  console.log(errors.length ? `${errors.length} violations in ${count} files` : `ok: ${count} files`);
  process.exit(errors.length ? 1 : 0);
}

// 마커 사이만 바꾼다. 블록이 없으면 끝에 덧붙이고, 이미 같으면 건드리지 않는다. 파일이 없으면 만든다.
function commandInstallRule({ positional }) {
  const file = path.resolve(positional[0] ?? fail('지침 파일 경로가 필요하다'));
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const start = text.indexOf(RULE_START);
  const end = text.indexOf(RULE_END, start);
  let next;
  if (start >= 0 && end >= 0) {
    const current = text.slice(start, end + RULE_END.length);
    if (current === RULE) {
      console.log(`unchanged: ${file}`);
      return;
    }
    next = text.slice(0, start) + RULE + text.slice(end + RULE_END.length);
  } else {
    const separator = text === '' ? '' : text.endsWith('\n') ? '\n' : '\n\n';
    next = `${text}${separator}${RULE}\n`;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, next);
  console.log(`updated: ${file}`);
}

const [command, ...rest] = process.argv.slice(2);
const parsed = parseArgs(rest);
switch (command) {
  case 'new':
    commandNew(parsed);
    break;
  case 'start':
    commandMove(parsed, 'in-progress');
    break;
  case 'done':
    commandMove(parsed, 'done');
    break;
  case 'move':
    commandMove(parsed);
    break;
  case 'check':
    commandCheck(parsed);
    break;
  case 'install-rule':
    commandInstallRule(parsed);
    break;
  case 'help':
  case '--help':
  case '-h':
    console.log(USAGE);
    break;
  case undefined:
    console.log(USAGE);
    process.exit(2);
    break;
  default:
    fail(`알 수 없는 명령: ${command}\n${USAGE}`);
}
