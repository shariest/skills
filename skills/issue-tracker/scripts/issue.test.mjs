import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const script = fileURLToPath(new URL('./issue.mjs', import.meta.url));
const date = '2026-10-27';
const name = `${date}_example.md`;
const memo = `abc1234, ${date}`;

function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'issue-tracker-test-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function run(root, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });
  assert.ifError(result.error);
  return result;
}

function success(root, ...args) {
  const result = run(root, ...args);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout;
}

function issueFile(root, status = 'pending') {
  return path.join(root, 'issues', status, name);
}

function create(root) {
  success(root, 'new', 'example', '--date', date);
  return issueFile(root);
}

function addVerification(file) {
  const text = fs.readFileSync(file, 'utf8')
    .replace('## 검증 방법\n', '## 검증 방법\n\n재현 요청과 회귀 테스트를 실행했다.\n')
    .replace('## 검증 결과\n', '## 검증 결과\n\n재현 요청은 성공했고 회귀 테스트 3개가 통과했다.\n');
  fs.writeFileSync(file, text);
}

function git(root, ...args) {
  const result = spawnSync('git', [
    '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgSign=false',
    '-c', 'user.name=Issue Tests', '-c', 'user.email=tests@example.invalid', ...args,
  ], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('new → start → done → reopen preserves one issue and valid status', (t) => {
  const root = fixture(t);
  const file = create(root);
  for (const status of ['pending', 'in-progress', 'done']) {
    assert.ok(fs.existsSync(path.join(root, 'issues', status, '.gitkeep')));
  }
  success(root, 'check');
  success(root, 'start', file);
  assert.ok(!fs.existsSync(file));
  addVerification(issueFile(root, 'in-progress'));
  success(root, 'done', issueFile(root, 'in-progress'), memo);
  success(root, 'check');
  assert.match(fs.readFileSync(issueFile(root, 'done'), 'utf8'), /- 상태: done \(abc1234, 2026-10-27\)/);
  success(root, 'move', issueFile(root, 'done'), 'pending');
  assert.ok(!fs.existsSync(issueFile(root, 'done')));
  success(root, 'check');
});

for (const status of ['pending', 'in-progress', 'done']) {
  test(`new refuses an existing issue in ${status}`, (t) => {
    const root = fixture(t);
    const file = create(root);
    if (status === 'in-progress') success(root, 'start', file);
    if (status === 'done') {
      addVerification(file);
      success(root, 'done', file, memo);
    }
    const original = fs.readFileSync(issueFile(root, status), 'utf8');
    const result = run(root, 'new', 'example', '--date', date);
    assert.equal(result.status, 2);
    assert.match(result.stderr, new RegExp(`issues/${status}/`));
    assert.equal(fs.readFileSync(issueFile(root, status), 'utf8'), original);
    if (status !== 'pending') assert.ok(!fs.existsSync(file));
    success(root, 'check');
  });
}

for (const command of ['done', 'move']) {
  test(`${command} cannot bypass completion requirements or move invalid input`, (t) => {
    const root = fixture(t);
    const file = create(root);
    const args = command === 'done' ? ['done', file] : ['move', file, 'done'];
    const empty = fs.readFileSync(file, 'utf8');
    assert.equal(run(root, ...args, memo).status, 2);
    assert.equal(fs.readFileSync(file, 'utf8'), empty);
    assert.ok(!fs.existsSync(issueFile(root, 'done')));
    addVerification(file);
    const verified = fs.readFileSync(file, 'utf8');
    for (const badMemo of [undefined, ' ', 'finished', 'abc1234, 2026-02-30']) {
      assert.equal(run(root, ...args, ...(badMemo === undefined ? [] : [badMemo])).status, 2);
      assert.equal(fs.readFileSync(file, 'utf8'), verified);
    }
    for (const title of ['검증 방법', '검증 결과']) {
      const withoutSection = verified.replace(new RegExp(`## ${title}\\n[\\s\\S]*?(?=\\n## |$)`), '');
      fs.writeFileSync(file, withoutSection);
      assert.equal(run(root, ...args, memo).status, 2);
      assert.ok(!fs.existsSync(issueFile(root, 'done')));
    }
    fs.writeFileSync(file, verified);
    success(root, ...args, memo);
    success(root, 'check');
  });
}

test('check rejects manually completed files without completion records', (t) => {
  const root = fixture(t);
  const file = create(root);
  const done = issueFile(root, 'done');
  const original = fs.readFileSync(file, 'utf8');
  fs.renameSync(file, done);
  fs.writeFileSync(done, original.replace('- 상태: pending', '- 상태: done'));
  let result = run(root, 'check');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /커밋 해시/);
  assert.match(result.stdout, /검증 방법/);
  assert.match(result.stdout, /검증 결과/);
  addVerification(done);
  fs.writeFileSync(done, fs.readFileSync(done, 'utf8').replace('- 상태: done', `- 상태: 완료 (${memo})`));
  success(root, 'check');
  fs.writeFileSync(done, fs.readFileSync(done, 'utf8').replace(date, '2026-02-30'));
  result = run(root, 'check');
  assert.equal(result.status, 1);
});

test('duplicate status metadata is rejected before any mutation', (t) => {
  const root = fixture(t);
  const file = create(root);
  const original = fs.readFileSync(file, 'utf8');
  for (const status of ['pending', 'done']) {
    const duplicate = `${original}\n- 상태: ${status}\n`;
    fs.writeFileSync(file, duplicate);
    assert.equal(run(root, 'check').status, 1);
    assert.equal(run(root, 'start', file).status, 2);
    assert.equal(fs.readFileSync(file, 'utf8'), duplicate);
    assert.ok(!fs.existsSync(issueFile(root, 'in-progress')));
  }
});

for (const fence of ['```', '~~~~', '````']) {
  test(`status updates ignore examples inside ${fence} fences and preserve CRLF`, (t) => {
    const root = fixture(t);
    const file = create(root);
    const example = `${fence}markdown\n- 상태: done\n## 검증 결과\n예시\n${fence}\n`;
    const text = (example + fs.readFileSync(file, 'utf8')).replace(/\n/g, '\r\n');
    fs.writeFileSync(file, text);
    success(root, 'check');
    success(root, 'start', file);
    const moved = fs.readFileSync(issueFile(root, 'in-progress'), 'utf8');
    assert.ok(moved.startsWith(example.replace(/\n/g, '\r\n')));
    assert.match(moved, /- 상태: in-progress\r\n/);
    assert.ok(!/(?<!\r)\n/.test(moved));
    assert.equal(run(root, 'done', issueFile(root, 'in-progress'), memo).status, 2);
  });
}

test('fenced metadata alone is missing metadata; headings in examples are not verification records', (t) => {
  const root = fixture(t);
  const file = create(root);
  fs.writeFileSync(file, '# Example\n\n```markdown\n- 상태: pending\n```\n');
  assert.equal(run(root, 'check').status, 1);
  assert.equal(run(root, 'start', file).status, 2);
  fs.writeFileSync(file, '# Example\n\n- 상태: pending\n\n````markdown\n```\n## 검증 방법\ncommand\n## 검증 결과\npassed\n````\n');
  assert.equal(run(root, 'done', file, memo).status, 2);
});

test('verification commands and results can be recorded in code blocks', (t) => {
  const root = fixture(t);
  const file = create(root);
  const template = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, template
    .replace('## 검증 방법\n', '## 검증 방법\n\n```sh\nnode --test\n```\n')
    .replace('## 검증 결과\n', '## 검증 결과\n\n~~~text\n3 tests passed\n~~~\n'));
  success(root, 'done', file, memo);
  success(root, 'check');
});

test('invalid dates are rejected, including dates in existing filenames', (t) => {
  const root = fixture(t);
  for (const invalid of ['2026-99-99', '2026-02-29', '2026-04-31']) {
    assert.equal(run(root, 'new', 'invalid', '--date', invalid).status, 2);
  }
  assert.ok(!fs.existsSync(path.join(root, 'issues')));
  const file = create(root);
  fs.renameSync(file, path.join(path.dirname(file), '2026-99-99_example.md'));
  assert.equal(run(root, 'check').status, 1);
  success(root, 'new', 'leap-day', '--date', '2028-02-29');
});

test('tracked moves stage updated metadata, but rejected completion leaves the index untouched', (t) => {
  const root = fixture(t);
  git(root, 'init', '-q');
  const file = create(root);
  git(root, 'add', 'issues');
  git(root, 'commit', '-qm', 'Create fixture');
  const beforeIndex = git(root, 'ls-files', '--stage');
  const beforeText = fs.readFileSync(file, 'utf8');
  assert.equal(run(root, 'done', file, memo).status, 2);
  assert.equal(git(root, 'ls-files', '--stage'), beforeIndex);
  assert.equal(fs.readFileSync(file, 'utf8'), beforeText);
  success(root, 'start', file);
  assert.match(git(root, 'show', `:issues/in-progress/${name}`), /- 상태: in-progress/);
  assert.ok(!fs.existsSync(file));
  success(root, 'check');
});
