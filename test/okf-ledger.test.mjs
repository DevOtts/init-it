// OKF session-ledger adoption (do-it one-home CONTRACT 7-8): the open card is a Session Card, the index is chosen
// per ledger folder by CONTENT (OKF bullets, legacy table, or none). Authored by DevOtts (https://github.com/DevOtts).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { mkFixture, run, cardsFor, envFor } from './helpers.mjs';
import {
  readCard, classifyCard, findOpenCard, detectIndex, upsertIndexBullet, addLogEntry, renderOpenCard, outcomeOf,
} from '../plugins/init-it/scripts/ledger.mjs';

const hist = (fx) => path.join(fx.root, '.agents', 'history');
const names = (fx) => fs.readdirSync(hist(fx)).filter((n) => !fs.statSync(path.join(hist(fx), n)).isDirectory()).sort();
const CASE_INSENSITIVE = (() => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'init-it-case-'));
  fs.writeFileSync(path.join(d, 'a.txt'), 'x');
  const ci = fs.existsSync(path.join(d, 'A.TXT'));
  fs.rmSync(d, { recursive: true, force: true });
  return ci;
})();

const OKF_INDEX = [
  '---', 'okf_version: "0.3"', 'title: "Session history (repo)"', 'description: "d"', '---', '',
  '# 2026-09', '', '* [legacy-one](claudemain/2026-09-01--legacy-one.md) - first', '',
].join('\n');

function useOkfIndex(fx, name = 'index.md') {
  fs.rmSync(path.join(hist(fx), 'INDEX.md'), { force: true });
  fs.writeFileSync(path.join(hist(fx), name), OKF_INDEX);
  fs.writeFileSync(path.join(hist(fx), 'log.md'), '# Session log\n\n## 2026-09-01\n* **Session**: [legacy-one](claudemain/2026-09-01--legacy-one.md) — claudemain · concluded\n');
}

test('OKF-01 the open card is a Session Card: draft + outcome open, legacy keys kept', () => {
  const fx = mkFixture();
  const r = run(fx, ['alpha', '--role', 'build'], { DO_IT_RUN_ID: 'run-7' });
  assert.equal(r.code, 0, r.err);
  const text = fs.readFileSync(cardsFor(fx, 'sess-0001')[0], 'utf8');
  assert.ok(text.startsWith('---\ntype: Session Card\n'), 'frontmatter at line 1, type first');
  for (const re of [/^status: draft$/m, /^x-conclude-it-outcome: open$/m, /^title: "alpha-build"$/m, /^implementation: \[alpha\]$/m,
    /^opened_at: /m, /^tags: \[init-it, build\]$/m, /^x-do-it-run: "run-7"$/m]) assert.match(text, re);
  const c = readCard(text);
  assert.equal(c.status, 'open');
  assert.equal(c.fields.session_id, 'sess-0001');
  assert.deepEqual(c.implementation, ['alpha']);
});

test('OKF-02 re-running updates the same card in place (no second card, opened_at kept)', () => {
  const fx = mkFixture();
  run(fx, ['alpha', '--role', 'build']);
  const p = cardsFor(fx, 'sess-0001')[0];
  const first = readCard(fs.readFileSync(p, 'utf8'));
  assert.equal(run(fx, ['beta', '--role', 'build']).code, 0);
  assert.equal(cardsFor(fx, 'sess-0001').length, 1);
  const again = readCard(fs.readFileSync(p, 'utf8'));
  assert.equal(again.opened_at, first.opened_at);
  assert.deepEqual(again.implementation, ['alpha', 'beta']);
});

test('OKF-03 index state "legacy only": the table row is added, no index.md/log.md appear, a notice is printed', () => {
  const fx = mkFixture();
  assert.deepEqual(names(fx), ['INDEX.md']);
  const r = run(fx, ['alpha', '--role', 'build']);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(names(fx), ['INDEX.md']);
  const t = fs.readFileSync(path.join(hist(fx), 'INDEX.md'), 'utf8');
  assert.match(t, /^\| 2026-10-18 \| claudemain \| repo \| alpha \| \[alpha-build\]\(claudemain\/2026-10-18--alpha-build\.md\) \| open \|/m);
  assert.doesNotMatch(t, /okf_version/);
  assert.match(r.err, /legacy INDEX\.md table in use/);
});

test('OKF-04 index state "OKF index.md": bullet under its month + log.md entry, idempotent', () => {
  const fx = mkFixture();
  useOkfIndex(fx);
  assert.equal(run(fx, ['alpha', '--role', 'build']).code, 0);
  const idx = fs.readFileSync(path.join(hist(fx), 'index.md'), 'utf8');
  const bullet = '* [alpha-build](claudemain/2026-10-18--alpha-build.md) - open: build session registered by init-it';
  assert.equal(idx.split('\n').filter((l) => l === bullet).length, 1);
  assert.ok(idx.indexOf('# 2026-10') < idx.indexOf('# 2026-09'), 'newest month first');
  assert.ok(idx.startsWith('---\nokf_version: "0.3"\n'));
  assert.doesNotMatch(idx, /^\| date/m);
  const log = fs.readFileSync(path.join(hist(fx), 'log.md'), 'utf8');
  assert.ok(log.indexOf('## 2026-10-18') > 0 && log.indexOf('## 2026-10-18') < log.indexOf('## 2026-09-01'));
  assert.match(log, /^\* \*\*Session\*\*: \[alpha-build\]\(claudemain\/2026-10-18--alpha-build\.md\) — claudemain · open$/m);
  const before = [idx, log];
  assert.equal(run(fx, ['alpha', '--role', 'build']).code, 0);
  assert.deepEqual([fs.readFileSync(path.join(hist(fx), 'index.md'), 'utf8'), fs.readFileSync(path.join(hist(fx), 'log.md'), 'utf8')], before);
  assert.equal(names(fx).filter((n) => n.toLowerCase() === 'index.md').length, 1);
});

test('OKF-05 index state "neither": index.md (OKF frontmatter, month section) and log.md are created', () => {
  const fx = mkFixture();
  fs.rmSync(path.join(hist(fx), 'INDEX.md'));
  assert.equal(run(fx, ['alpha', '--role', 'build']).code, 0);
  assert.deepEqual(names(fx), ['index.md', 'log.md']);
  const idx = fs.readFileSync(path.join(hist(fx), 'index.md'), 'utf8');
  assert.match(idx, /^---\nokf_version: "0\.3"\ntitle: "Session history \(repo\)"\ndescription: ".+"\n---\n\n# 2026-10\n\n\* \[alpha-build\]\(claudemain\/2026-10-18--alpha-build\.md\) - /);
  assert.match(fs.readFileSync(path.join(hist(fx), 'log.md'), 'utf8'), /^# Session log\n\n## 2026-10-18\n\* \*\*Session\*\*: /);
  const lint = fs.readFileSync(path.join(hist(fx), 'log.md'), 'utf8');
  assert.doesNotMatch(lint, /^---/, 'log.md has no frontmatter');
});

test('OKF-06 detection is by content, not by name (case-insensitive filesystems)', () => {
  // OKF bullets stored under the upper-case name: OKF mode, written back to the same file, no table, no second index
  const a = mkFixture();
  useOkfIndex(a, 'INDEX.md');
  assert.equal(detectIndex(hist(a)).mode, 'okf');
  assert.equal(run(a, ['alpha', '--role', 'build']).code, 0);
  const upper = names(a).filter((n) => n.toLowerCase() === 'index.md');
  assert.deepEqual(upper, ['INDEX.md']);
  const t = fs.readFileSync(path.join(hist(a), 'INDEX.md'), 'utf8');
  assert.match(t, /^\* \[alpha-build\]\(/m);
  assert.doesNotMatch(t, /^\| date/m);
  // A legacy table stored under the lower-case name: legacy mode, row appended, no OKF conversion
  const b = mkFixture();
  fs.renameSync(path.join(hist(b), 'INDEX.md'), path.join(hist(b), 'tmp-name'));
  fs.renameSync(path.join(hist(b), 'tmp-name'), path.join(hist(b), 'index.md'));
  assert.equal(detectIndex(hist(b)).mode, 'legacy');
  assert.equal(run(b, ['alpha', '--role', 'build']).code, 0);
  assert.deepEqual(names(b), ['index.md']);
  const u = fs.readFileSync(path.join(hist(b), 'index.md'), 'utf8');
  assert.match(u, /^\| 2026-10-18 \| claudemain \| repo \| alpha \|/m);
  assert.doesNotMatch(u, /okf_version/);
  assert.equal(fs.existsSync(path.join(hist(b), 'log.md')), false);
});

test('OKF-07 detectIndex: none / okf / legacy / empty file', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'init-it-det-'));
  assert.equal(detectIndex(d).mode, 'none');
  fs.writeFileSync(path.join(d, 'INDEX.md'), '');
  assert.equal(detectIndex(d).mode, 'okf');
  fs.writeFileSync(path.join(d, 'INDEX.md'), '# x\n\n| date | alias | project | session | status | tags | summary |\n|---|---|---|---|---|---|---|\n');
  assert.equal(detectIndex(d).mode, 'legacy');
  fs.writeFileSync(path.join(d, 'INDEX.md'), '# x\n\n* [a](b/c.md) - d\n\n| date | alias | project | session | status | tags | summary |\n|---|---|---|---|---|---|---|\n');
  assert.equal(detectIndex(d).mode, 'okf', 'bullets win over a stray table');
  fs.rmSync(d, { recursive: true, force: true });
});

test('OKF-08 readers accept status: open (legacy) and x-conclude-it-outcome: open', () => {
  const legacy = readCard('---\nsession: a\nsession_id: s1\nstatus: open\nopened_at: 2026-10-18T09:00:00Z\n---\n');
  const okf = readCard('---\ntype: Session Card\nstatus: draft\nx-conclude-it-outcome: open\nsession: a\nsession_id: s2\nopened_at: 2026-10-18T09:00:00Z\n---\n');
  assert.equal(legacy.status, 'open');
  assert.equal(okf.status, 'open');
  const t0 = Date.parse('2026-10-18T09:00:00Z');
  assert.equal(classifyCard(okf, t0 + 3600e3), 'open');
  assert.equal(classifyCard(okf, t0 + 30 * 3600e3), 'stale-open');
  assert.equal(classifyCard(legacy, t0 + 30 * 3600e3), 'stale-open');
  const closed = readCard('---\ntype: Session Card\nstatus: stable\nx-conclude-it-outcome: shipped\n---\n');
  assert.equal(classifyCard(closed), 'concluded');
  assert.equal(outcomeOf({ status: 'stable' }), null);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'init-it-find-'));
  fs.mkdirSync(path.join(d, 'al'));
  fs.writeFileSync(path.join(d, 'al', '2026-10-18--a.md'), '---\nsession: a\nalias: al\nsession_id: s1\nstatus: open\n---\n');
  fs.writeFileSync(path.join(d, 'al', '2026-10-18--b.md'), '---\ntype: Session Card\nstatus: draft\nx-conclude-it-outcome: open\nsession: b\nalias: al\nsession_id: s2\n---\n');
  assert.equal(findOpenCard(d, { session_id: 's1', alias: 'al', date: 'x', session: 'a' }).file, '2026-10-18--a.md');
  assert.equal(findOpenCard(d, { session_id: 's2', alias: 'al', date: 'x', session: 'b' }).file, '2026-10-18--b.md');
  fs.rmSync(d, { recursive: true, force: true });
});

test('OKF-09 index/log helpers: new month goes in date order; log keeps newest first', () => {
  const meta = { title: 't', description: 'd' };
  let t = upsertIndexBullet(null, { date: '2026-10-18', title: 'a', link: 'x/a.md', description: 'da' }, meta);
  t = upsertIndexBullet(t, { date: '2026-08-02', title: 'b', link: 'x/b.md', description: 'db' }, meta);
  t = upsertIndexBullet(t, { date: '2026-09-02', title: 'c', link: 'x/c.md', description: '' }, meta);
  t = upsertIndexBullet(t, { date: '2026-10-19', title: 'a2', link: 'x/a2.md', description: 'd' }, meta);
  const heads = t.split('\n').filter((l) => l.startsWith('# '));
  assert.deepEqual(heads, ['# 2026-10', '# 2026-09', '# 2026-08']);
  assert.ok(t.indexOf('[a2]') < t.indexOf('[a]'), 'newest bullet first within a month');
  assert.ok(t.includes('* [c](x/c.md)\n'), 'no description, no dash');
  let l = addLogEntry(null, { date: '2026-10-18', title: 'a', link: 'x/a.md', alias: 'al', outcome: 'open' });
  l = addLogEntry(l, { date: '2026-10-20', title: 'n', link: 'x/n.md', alias: 'al', outcome: 'open' });
  assert.ok(l.indexOf('## 2026-10-20') < l.indexOf('## 2026-10-18'));
});

test('OKF-10 a hostile session name cannot forge frontmatter keys or index bullets', () => {
  const c = renderOpenCard({ session: 'x\nstatus: stable', alias: 'a', session_id: 'i', project: 'p', cwd: '/w', date: '2026-10-18', implementation: [], opened_at: '2026-10-18T00:00:00Z', role: 'other' });
  assert.equal(c.split('\n').filter((l) => l.startsWith('status:')).length, 1);
  assert.match(c, /^status: draft$/m);
});

test('OKF-11 conclude-it closes the new open card (skipped when ledger-card is not given via DOIT_LEDGER_CARD)',
  { skip: !(process.env.DOIT_LEDGER_CARD && fs.existsSync(process.env.DOIT_LEDGER_CARD)) && 'set DOIT_LEDGER_CARD' }, () => {
    for (const mode of ['legacy', 'okf']) {
      const fx = mkFixture();
      if (mode === 'okf') useOkfIndex(fx);
      assert.equal(run(fx, ['alpha', '--role', 'build']).code, 0);
      const body = path.join(fx.base, 'body.md');
      fs.writeFileSync(body, '**Objective:** built alpha.\n');
      const r = spawnSync(process.execPath, [process.env.DOIT_LEDGER_CARD, 'upgrade', '--repo', fx.root, '--session-id', 'sess-0001', '--status', 'concluded',
        '--body-file', body, '--alias', 'claudemain', '--session', 'alpha-build', '--date', '2026-10-18'], { cwd: fx.root, encoding: 'utf8', env: envFor(fx) });
      assert.equal(r.status, 0, r.stderr);
      const cards = cardsFor(fx, 'sess-0001');
      assert.equal(cards.length, 1, `${mode}: closed in place`);
      const text = fs.readFileSync(cards[0], 'utf8');
      assert.match(text, /^type: Session Card$/m);
      assert.match(text, /^(status: stable|x-conclude-it-outcome: concluded)$/m);
      assert.doesNotMatch(text, /^x-conclude-it-outcome: open$/m);
      assert.match(text, /^implementation: \[alpha\]$/m);
    }
  });
