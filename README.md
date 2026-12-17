# init-it

Tell the harness which implementation this Claude Code session is about. One deterministic script, no context boot (that is `/session-init`), no network, no model calls, zero dependencies (Node 18+).

```
/init-it @docs/implementations/<name>        # register, open card, INDEX row
/init-it <name> --role build                 # plan | build | review | conclude | other
/init-it <name> --rename                     # prints the /rename hint (no scripted rename exists)
/init-it --none                              # this session is not about an implementation
```

What one run writes:

1. `docs/implementations/<name>/status.json` `sessions[]`: one entry, through build-it's single writer (`status-write session add --by init-it`). Idempotent per `session_id`; a second run with another role updates the role.
2. `.agents/history/<alias>/<date>--<name>-<role>.md`: an open ledger card, an [OKF](https://github.com/DevOtts/do-it) Session Card (`type: Session Card`, `title`, `description`, `status: draft`, `x-conclude-it-outcome: open`, `generated`), keeping `implementation: [<name>]`, `opened_at` and every legacy key. conclude-it closes it in place.
3. The ledger index, decided per folder by the *content* of the index file (not its name; `index.md` and `INDEX.md` are one file on a case-insensitive disk):
   - OKF `index.md` present: one bullet under its `# YYYY-MM` section plus one `log.md` entry (same format as conclude-it).
   - Only a legacy `INDEX.md` table: one table row, as before (8-column table with `Impl`; legacy rows are never rewritten, see `DECISIONS.md` D-02). No split; `do-it migrate` converts it.
   - Neither: a new `index.md` (OKF bundle root) and `log.md`.

Readers of open cards accept both `status: open` (cards written before 0.2.0) and `x-conclude-it-outcome: open`.

`/conclude-it` Step 2.5 later rewrites that same card in place and sets `ended_at` (conclude-it's `scripts/ledger-card.mjs`). build-it (run start) and review-it (preflight) call this script by path with `--role build` / `--role review`. plan-it prints `run /init-it <name> --role build` in its hand-off.

## Install

```
/plugin marketplace add DevOtts/init-it
/plugin install init-it@init-it
```

init-it needs build-it (its `status-write.mjs` is the only writer of `status.json`). do-it lists init-it as an optional companion (`required: false`).

## Layout

| Path | What |
|---|---|
| `plugins/init-it/scripts/init-it.mjs` | CLI and the exported `register()` routine |
| `plugins/init-it/scripts/ledger.mjs` | card reader (`readCard`, `classifyCard` for "stale open"), OKF card render, index detection and bullet/log/table upserts, lock, atomic write |
| `plugins/init-it/skills/init-it/SKILL.md` | the skill |
| `test/` | `node --test` suites; `test/fixtures/repo` is the fixture ledger (3 legacy cards, 1 open, 1 stale open, a legacy `INDEX.md` table) |
| `DECISIONS.md` | defaults taken where the spec was silent or in conflict |

## Environment

| Variable | Use |
|---|---|
| `CLAUDE_CODE_SESSION_ID` | session id (missing → `"unknown"` + warning) |
| `CLAUDE_CONFIG_DIR` | alias: `~/.claude-acme` → `claudeacme` |
| `INIT_IT_ALIAS` | explicit alias override |
| `~/.claude/init-it.json` | `{"default_alias": "claudemain"}` for the default config dir |
| `DOIT_STATUS_WRITE` | path to build-it's `status-write.mjs` (else the newest installed build-it) |

## Where files go

The ledger stays at `<repo>/.agents/history/` (the do-it one-home layout does not move it). init-it writes nothing under `.do-it/`.

## Tests

```
DOIT_STATUS_WRITE=<build-it>/plugins/build-it/scripts/status/status-write.mjs npm test
```

Set `DOIT_LEDGER_CARD=<conclude-it>/plugins/conclude-it/skills/conclude-it/scripts/ledger-card.mjs` to also run the checks that conclude-it closes the new card (skipped otherwise).

Needs a build-it with init-it support in status-write (`session add --create`, role update): build-it PR "init-it support".

---
_Authored by [DevOtts](https://github.com/DevOtts)._
