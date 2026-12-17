# Changelog

## 0.2.0 (2026-12-17)

OKF session-ledger adoption (do-it one-home, CONTRACT 7-8).

- The open ledger card is now an OKF v0.3 Session Card: `type: Session Card`, `title`, `description`, `status: draft`, `x-conclude-it-outcome: open`, `generated: { by: "init-it/<version>", at }`. `implementation`, `opened_at` and every other key are kept; `x-do-it-run` is written when `DO_IT_RUN_ID` is set. conclude-it still closes the card in place.
- Index, chosen per ledger folder by content (table versus bullet list), never by file name, so it is right on case-insensitive filesystems: OKF `index.md` gets a bullet under its `# YYYY-MM` section and a `log.md` entry; a legacy `INDEX.md` table keeps getting its row (no split, plus a notice); with neither, `index.md` and `log.md` are created.
- Readers of open cards (`readCard`, `classifyCard`, `findOpenCard`) accept both `status: open` and `x-conclude-it-outcome: open`.
- Hygiene (public repo): fixtures and tests use invented aliases and project names; owner name and home paths removed from tests and DECISIONS.md; the ledger-card race test takes its path only from `DOIT_LEDGER_CARD`.
- New `test/okf-ledger.test.mjs` (index states, case-insensitive detection, both readers, close by conclude-it).

## 0.1.0 (2026-11-06)

First release (do-it 1.1 epic I1, decision D1: public).

- Marketplace renamed `init-it` (was `devotts`, which clashed with the do-it hub); README install section.

- `/init-it`: register a session against `docs/implementations/<name>` (status.json `sessions[]` via build-it's status-write, open ledger card, INDEX row with the new `Impl` column), `--role`, `--none`, `--rename` (hint only), `--allow-done`.
- `ledger.mjs`: tolerant card reader (legacy cards without `implementation` read as unknown), `classifyCard` ("stale open" after 24 h).
- Test contract T-A-01..T-A-20 (T-A-14/15 in conclude-it), plus adversarial suite.

---
_Authored by [DevOtts](https://github.com/DevOtts)._
