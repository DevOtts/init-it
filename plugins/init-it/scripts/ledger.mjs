// ledger.mjs - session ledger card + INDEX helpers for init-it. Zero dependencies, Node 18+.
// Format: <repo>/.agents/history/<alias>/YYYY-MM-DD--<session>.md (the /conclude-it Step 2.5 ledger) plus its index.
// The open card is an OKF v0.3 Session Card (type, title, description, status: draft, x-conclude-it-outcome: open,
// generated) that keeps the legacy keys and the init-it keys `implementation: [..]` and `opened_at`.
// The index is decided per ledger folder: an OKF index.md (bullets) + log.md, or a legacy INDEX.md table (kept).
// Authored by DevOtts (https://github.com/DevOtts).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const STALE_OPEN_MS = 24 * 60 * 60 * 1000;
export const INDEX_HEADER_IMPL = '| date | alias | project | impl | session | status | tags | summary |';
export const INDEX_SEP_IMPL = '|---|---|---|---|---|---|---|---|';
const LEGACY_FIELDS = ['session', 'alias', 'session_id', 'project', 'cwd', 'date', 'status'];

// ---------- card parsing (tolerant: legacy cards, stray colons, comments) ----------

function stripComment(v) {
  // A YAML-style trailing comment: whitespace then '#'. Never inside [...] or quotes.
  let depth = 0; let q = null;
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '[') depth++;
    else if (c === ']') depth = Math.max(0, depth - 1);
    else if (c === '#' && depth === 0 && i > 0 && /\s/.test(v[i - 1])) return v.slice(0, i).trimEnd();
  }
  return v;
}

export function parseList(v) {
  if (v == null) return null;
  const s = String(v).trim();
  if (s === '' || s === '[]') return [];
  const inner = s.startsWith('[') && s.endsWith(']') ? s.slice(1, -1) : s;
  return inner.split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
}

// Returns { fields, order, body, hasFrontmatter }. Key = text before the FIRST colon, so a value with a
// colon in it ("summary: a: b") keeps its colon; a header line with no colon is ignored, never a throw.
export function parseCard(text) {
  const src = String(text ?? '').replace(/^﻿/, '');
  const lines = src.split(/\r?\n/);
  const fields = {}; const order = [];
  if (lines[0]?.trim() !== '---') return { fields, order, body: src, hasFrontmatter: false };
  let end = -1;
  for (let i = 1; i < lines.length; i++) if (lines[i].trim() === '---') { end = i; break; }
  if (end < 0) return { fields, order, body: src, hasFrontmatter: false };
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    const c = line.indexOf(':');
    if (c <= 0) continue;
    const key = line.slice(0, c).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key)) continue;
    const val = stripComment(line.slice(c + 1).trim());
    if (!(key in fields)) order.push(key);
    fields[key] = val;
  }
  return { fields, order, body: lines.slice(end + 1).join('\n'), hasFrontmatter: true };
}

export const unq = (v) => {
  if (v == null) return null; const t = String(v).trim();
  if (/^".*"$/.test(t)) { try { return JSON.parse(t); } catch { return t.slice(1, -1); } }
  return /^'.*'$/.test(t) ? t.slice(1, -1).replace(/''/g, "'") : t;
};
export const OKF_STATUS = new Set(['draft', 'stable', 'deprecated']);
export const OUTCOME_KEY = 'x-conclude-it-outcome';
// The family outcome: x-conclude-it-outcome, else a non-OKF legacy `status` value (cards written before OKF).
// A reader of "is this card open?" accepts both `status: open` (legacy) and `x-conclude-it-outcome: open`.
export function outcomeOf(fields) {
  const o = unq(fields[OUTCOME_KEY]);
  if (o != null && o !== '') return o;
  const st = unq(fields.status);
  return st && !OKF_STATUS.has(st) ? st : null;
}

// The reader every consumer can share. implementation: absent -> 'unknown' (legacy card), '[]' -> [].
export function readCard(text) {
  const { fields, body, hasFrontmatter } = parseCard(text);
  const impl = 'implementation' in fields ? parseList(fields.implementation) : 'unknown';
  return {
    hasFrontmatter,
    fields,
    body,
    session: fields.session ?? 'unknown',
    session_id: fields.session_id || 'unknown',
    alias: fields.alias || 'unknown',
    status: outcomeOf(fields) || 'unknown',
    lifecycle: unq(fields.status) || null,
    implementation: impl,
    opened_at: fields.opened_at || null,
    date: fields.date || null,
  };
}

// open (fresh) | stale-open (open > 24 h, no conclude) | concluded | <other legacy status as-is> | unknown
export function classifyCard(card, now = Date.now()) {
  const st = String(card.status || 'unknown').toLowerCase(); // card.status is the family outcome (see readCard)
  if (st !== 'open') return st === '' ? 'unknown' : (st === 'concluded' || st === 'shipped' ? 'concluded' : st);
  let t = card.opened_at ? Date.parse(card.opened_at) : NaN;
  if (Number.isNaN(t) && card.date) t = Date.parse(`${card.date}T00:00:00`);
  if (Number.isNaN(t)) return 'open';
  return now - t > STALE_OPEN_MS ? 'stale-open' : 'open';
}

const yamlList = (xs) => `[${xs.join(', ')}]`;
// A YAML 1.2 double-quoted scalar (a JSON string); newlines flattened so a value can never forge another key.
export const yq = (v) => JSON.stringify(String(v ?? '').replace(/[\r\n]+/g, ' ').trim());
export const isoNow = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
export function pluginVersion() {
  try {
    const p = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.claude-plugin', 'plugin.json');
    return JSON.parse(fs.readFileSync(p, 'utf8')).version || '0.0.0';
  } catch { return '0.0.0'; }
}
export const generatedBy = () => `init-it/${pluginVersion()}`;
export const cardDescription = (role) => `open: ${role} session registered by init-it`;

export function renderOpenCard(c0, { at = isoNow() } = {}) {
  // A header value is one line: a newline in a value would forge another header field (INIT-08).
  const one = (v) => (typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ') : v);
  const c = { ...Object.fromEntries(Object.entries(c0).map(([k, v]) => [k, one(v)])), implementation: c0.implementation.map(one) };
  const head = [
    '---',
    'type: Session Card',
    `title: ${yq(c.session)}`,
    `description: ${yq(cardDescription(c.role))}`,
    'status: draft',
    `${OUTCOME_KEY}: open`,
    `session: ${c.session}`,
    `alias: ${c.alias}`,
    `session_id: ${c.session_id}`,
    `project: ${c.project}`,
    `cwd: ${c.cwd}`,
    `date: ${c.date}`,
    `implementation: ${yamlList(c.implementation)}`,
    `opened_at: ${c.opened_at}`,
    `tags: ${yamlList(['init-it', c.role])}`,
    `generated: { by: ${yq(generatedBy())}, at: ${yq(at)} }`,
  ];
  if (c0.run_id) head.push(`x-do-it-run: ${yq(c0.run_id)}`);
  head.push('---');
  const impl = c.implementation.length ? c.implementation.join(', ') : 'none (registered with --none)';
  const body = [
    `**Objective:** open ${c.role} session, registered by /init-it. /conclude-it Step 2.5 rewrites this card in place.`,
    `**Role:** ${c.role}`,
    `**Implementation:** ${impl}`,
    '**Key results:** not concluded yet.',
  ];
  return head.concat(body).join('\n') + '\n';
}

// ---------- INDEX ----------

const cell = (v) => String(v ?? '').replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|').trim();
export function indexRow(r) {
  return `| ${cell(r.date)} | ${cell(r.alias)} | ${cell(r.project)} | ${cell(r.impl)} | [${cell(r.session)}](${r.link}) | ${cell(r.status)} | ${cell(r.tags)} | ${cell(r.summary)} |`;
}

export function splitCells(line) {
  const t = line.trim();
  if (!t.startsWith('|')) return null;
  const cells = []; let cur = '';
  for (let i = 1; i < t.length; i++) {
    const ch = t[i];
    if (ch === '\\' && t[i + 1] === '|') { cur += '\\|'; i++; continue; }
    if (ch === '|') { cells.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim() !== '') cells.push(cur.trim());
  return cells;
}

const isSep = (line) => /^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(line);
function isHeader(lines, i) {
  const cells = splitCells(lines[i] || '');
  if (!cells || !isSep(lines[i + 1] || '')) return false;
  const low = cells.map((c) => c.toLowerCase());
  return low.includes('date') && low.includes('session');
}

// A row "is" a card's row only when its session cell (the first cell that is exactly one markdown link)
// points at that card, bare or with a path prefix such as `.agents/history/`. A summary cell that merely
// quotes the link of another card never matches (INIT-08).
export function rowLinksTo(line, link) {
  const cells = splitCells(line);
  if (!cells) return false;
  const c = cells.find((x) => /^\[[^\]]*\]\([^()\s]+\)$/.test(x));
  if (!c) return false;
  const target = /\]\(([^()\s]+)\)$/.exec(c)[1];
  return target === link || target.endsWith(`/${link}`);
}

// Inserts or replaces the row whose link points at `link`. Legacy rows are never touched byte for byte.
// When the first table has no Impl column, a new 8-column table block is put above it (newest first),
// so legacy 7-cell rows keep rendering under their own header.
export function upsertIndex(text, { link, row, project }) {
  if (text == null || text.trim() === '') {
    return `# Session history (${project})\n\n${INDEX_HEADER_IMPL}\n${INDEX_SEP_IMPL}\n${row}\n`;
  }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (rowLinksTo(lines[i], link)) {
      lines[i] = row;
      return lines.join(eol);
    }
  }
  // Prefer a table that already has the Impl column anywhere in the file; else the first table.
  let h = -1; let firstAny = -1;
  for (let i = 0; i < lines.length; i++) {
    if (!isHeader(lines, i)) continue;
    if (firstAny < 0) firstAny = i;
    if (splitCells(lines[i]).some((c) => c.toLowerCase() === 'impl')) { h = i; break; }
  }
  if (h < 0) h = firstAny;
  if (h < 0) {
    const tail = text.endsWith('\n') ? '' : eol;
    return `${text}${tail}${eol}${INDEX_HEADER_IMPL}${eol}${INDEX_SEP_IMPL}${eol}${row}${eol}`;
  }
  const hasImpl = splitCells(lines[h]).some((c) => c.toLowerCase() === 'impl');
  if (hasImpl) lines.splice(h + 2, 0, row);
  else lines.splice(h, 0, INDEX_HEADER_IMPL, INDEX_SEP_IMPL, row, '');
  return lines.join(eol);
}

// ---------- OKF index.md / log.md (same format as conclude-it's ledger.mjs) ----------

const mdText = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/([[\]])/g, '\\$1').trim();
export function bulletLine(e) {
  const head = e.link ? `* [${mdText(e.title)}](${e.link})` : `* ${mdText(e.title)}`;
  const d = String(e.description ?? '').replace(/[\r\n]+/g, ' ').trim();
  return d ? `${head} - ${d}` : head;
}
export function logLine(e) {
  const ref = e.link ? `[${mdText(e.title)}](${e.link})` : mdText(e.title);
  const tail = [e.alias, e.outcome].map((x) => String(x ?? '').replace(/[\r\n]+/g, ' ').trim()).filter(Boolean).join(' · ');
  return `* **Session**: ${ref}${tail ? ` — ${tail}` : ''}`;
}
export const defaultIndexMeta = (project) => ({
  title: `Session history${project ? ` (${project})` : ''}`,
  description: 'One card per session that worked here, newest first. Read the card before distilling a transcript.',
});
const DATE = /^(\d{4}-\d{2}-\d{2})/;
const monthOf = (d) => (DATE.exec(String(d ?? '')) || [])[1]?.slice(0, 7) || null;
const dayOf = (d) => (DATE.exec(String(d ?? '')) || [])[1] || null;
const indexHeader = ({ title, description }) => ['---', 'okf_version: "0.3"', `title: ${yq(title)}`, `description: ${yq(description)}`, '---', ''].join('\n');
const linkOfBullet = (l) => { const m = /^\* \[(?:[^\]\\]|\\.)*\]\(([^()\s]+)\)/.exec(l); return m ? m[1] : null; };

export function renderIndex(meta, entries) {
  const out = [indexHeader(meta)];
  let cur;
  for (const e of entries) {
    const m = monthOf(e.date) || 'Undated';
    if (m !== cur) { out.push(`# ${m}`, ''); cur = m; }
    out.push(bulletLine(e));
  }
  out.push('');
  return `${out.join('\n').replace(/\n+$/, '')}\n`;
}
// Upsert one bullet: replace the bullet linking the same card, else insert at the top of its month section
// (creating the section in date order, newest first).
export function upsertIndexBullet(text, e, meta) {
  const line = bulletLine(e);
  if (text == null || text.trim() === '') return renderIndex(meta, [e]);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) if (e.link && linkOfBullet(lines[i]) === e.link) { if (lines[i] === line) return text; lines[i] = line; return lines.join(eol); }
  const m = monthOf(e.date) || 'Undated';
  const h = lines.findIndex((l) => l === `# ${m}`);
  if (h >= 0) { let j = h + 1; while (j < lines.length && lines[j].trim() === '') j++; lines.splice(j, 0, line); return lines.join(eol); }
  let at = -1;
  for (let i = 0; i < lines.length; i++) {
    const x = /^# (\d{4}-\d{2}|Undated|Notes.*)$/.exec(lines[i]); if (!x) continue;
    if (m === 'Undated' ? x[1].startsWith('Notes') : (!/^\d/.test(x[1]) || x[1] < m)) { at = i; break; }
  }
  const block = [`# ${m}`, '', line, ''];
  if (at < 0) { while (lines.length && lines[lines.length - 1] === '') lines.pop(); lines.push('', ...block); }
  else lines.splice(at, 0, ...block);
  return `${lines.join(eol).replace(/(\r?\n)+$/, '')}${eol}`;
}
export function addLogEntry(text, e) {
  const d = dayOf(e.date); if (!d) return text;
  const line = logLine(e);
  if (text == null || text.trim() === '') return `# Session log\n\n## ${d}\n${line}\n`;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const h = lines.findIndex((l) => l === `## ${d}`);
  if (h >= 0) {
    for (let j = h + 1; j < lines.length && !/^##? /.test(lines[j]); j++) if (lines[j] === line) return text;
    lines.splice(h + 1, 0, line); return lines.join(eol);
  }
  const at = lines.findIndex((l) => { const x = /^## (\d{4}-\d{2}-\d{2})$/.exec(l); return x && x[1] < d; });
  if (at < 0) { while (lines.length && lines[lines.length - 1] === '') lines.pop(); lines.push('', `## ${d}`, line); return `${lines.join(eol)}${eol}`; }
  lines.splice(at, 0, `## ${d}`, line, '');
  return lines.join(eol);
}

// Which index format does this ledger folder use? Decided by CONTENT, not by file name: on a case-insensitive
// filesystem index.md and INDEX.md are one file, so the name can lie. A markdown table (date/session header row)
// with no OKF frontmatter and no bullet list is legacy; anything else (bullets, okf_version, empty) is OKF.
// Returns { mode: 'okf' | 'legacy' | 'none', file, text }. `file` is the name as stored on disk.
export function detectIndex(dir) {
  let names = []; try { names = fs.readdirSync(dir); } catch { /* no folder yet */ }
  const file = names.includes('index.md') ? 'index.md' : names.includes('INDEX.md') ? 'INDEX.md' : null;
  if (!file) return { mode: 'none', file: null, text: null };
  const text = fs.readFileSync(path.join(dir, file), 'utf8');
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const hasFm = /^okf_version\s*:/m.test(text) && lines[0].trim() === '---';
  const hasBullet = lines.some((l) => linkOfBullet(l));
  let hasTable = false;
  for (let i = 0; i < lines.length; i++) if (isHeader(lines, i)) { hasTable = true; break; }
  const legacy = hasTable && !hasFm && !hasBullet;
  return { mode: legacy ? 'legacy' : 'okf', file, text };
}

// ---------- lock + atomic write (same discipline as status-write) ----------

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
export function withLockSync(lock, fn, { timeoutMs = 8000, staleMs = 30000 } = {}) {
  const start = Date.now(); let delay = 5;
  for (;;) {
    try {
      const fd = fs.openSync(lock, 'wx');
      fs.writeSync(fd, `${process.pid} ${Date.now()}\n`); fs.closeSync(fd);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let seen = null; let dead = false; let age = 0;
      try {
        age = Date.now() - fs.statSync(lock).mtimeMs;
        seen = fs.readFileSync(lock, 'utf8');
        const pid = parseInt(seen, 10);
        if (pid > 0 && pid !== process.pid) { try { process.kill(pid, 0); } catch (k) { dead = k.code === 'ESRCH'; } }
      } catch { continue; }
      if (age > staleMs || dead) {
        const grave = `${lock}.${process.pid}.${Date.now()}.stale`;
        try { fs.renameSync(lock, grave); } catch { continue; }
        let moved = null; try { moved = fs.readFileSync(grave, 'utf8'); } catch { /* gone */ }
        if (moved !== seen) { try { fs.linkSync(grave, lock); } catch { /* re-taken */ } }
        try { fs.unlinkSync(grave); } catch { /* gone */ }
        continue;
      }
      if (Date.now() - start > timeoutMs) { const er = new Error(`could not acquire lock ${lock}`); er.code = 'ELOCK'; throw er; }
      sleepSync(delay + Math.floor(Math.random() * delay)); delay = Math.min(delay * 2, 100);
    }
  }
  try { return fn(); } finally { try { fs.unlinkSync(lock); } catch { /* gone */ } }
}

// Removes `<file>.<pid>.tmp` left by a writer that was killed between temp write and rename. Called while
// holding the ledger lock, so a live writer's temp can only belong to a process that is still running.
function sweepDeadTemps(file) {
  const dir = path.dirname(file); const base = path.basename(file);
  let names = []; try { names = fs.readdirSync(dir); } catch { return; }
  for (const n of names) {
    if (!n.startsWith(`${base}.`) || !n.endsWith('.tmp')) continue;
    const pid = Number(n.slice(base.length + 1, -4));
    if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) continue;
    let dead = false; try { process.kill(pid, 0); } catch (k) { dead = k.code === 'ESRCH'; }
    if (dead) { try { fs.unlinkSync(path.join(dir, n)); } catch { /* gone */ } }
  }
}

export function writeAtomicText(file, text, crashPoint) {
  const tmp = `${file}.${process.pid}.tmp`;
  sweepDeadTemps(file);
  try { fs.unlinkSync(tmp); } catch { /* absent */ }
  const fd = fs.openSync(tmp, 'wx');
  try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  if (crashPoint && process.env.INIT_IT_TEST_CRASH === crashPoint) process.exit(137); // test-only hook
  fs.renameSync(tmp, file);
}

// Finds this session's open card anywhere in the ledger (all alias dirs). Unknown ids never match by id;
// they match only an open unknown-id card with the same alias, date and session name.
export function findOpenCard(historyDir, { session_id, alias, date, session }) {
  let dirs = [];
  try { dirs = fs.readdirSync(historyDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')); } catch { return null; }
  for (const d of dirs) {
    let files = [];
    try { files = fs.readdirSync(path.join(historyDir, d.name)).filter((f) => f.endsWith('.md')); } catch { continue; }
    for (const f of files) {
      const p = path.join(historyDir, d.name, f);
      let card;
      try { card = readCard(fs.readFileSync(p, 'utf8')); } catch { continue; }
      if (card.status !== 'open') continue;
      if (session_id !== 'unknown') { if (card.session_id === session_id) return { path: p, alias: d.name, file: f, card }; }
      else if (card.session_id === 'unknown' && d.name === alias && card.date === date && card.session === session) return { path: p, alias: d.name, file: f, card };
    }
  }
  return null;
}

export { LEGACY_FIELDS };
