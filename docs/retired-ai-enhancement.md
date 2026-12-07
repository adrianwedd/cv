# Retired: AI prose proposals (#399)

The AI proposal stage was retired on 2026-12-07. This note records what it did,
why it went, and what replaced it, so the removal is auditable rather than
mysterious.

## What it was

Two scripts, last wired into `.github/workflows/cv-enhancement.yml`:

- `enhance.js` asked a model for per-section rewrites of `professional_summary`
  and experience/project descriptions, writing PROPOSALS to
  `data/ai-enhancements.json` and never touching `base-cv.json` directly.
- `verify-proposals.js` rejected proposals with unsupported numbers, new
  credentials, corporate filler or drastic length change, then applied survivors
  to `data/base-cv.json` and recorded verdicts in `data/proposal-review.json`.

The #399 defect: the workflow read `data/ai-enhancements.json` after the writer
step and ran verification on whatever artifact was present, without checking run
identity. An interrupted run could therefore leave an earlier SUCCESS artifact
available for verification.

## Why it was retired rather than repaired

Three measurements, made on `main@639b9c9f`:

1. The stage had already stopped running. Since #402 the workflow's proposal step
   is a literal `echo "status=SKIPPED"`; no workflow invokes `enhance.js`,
   `verify-proposals.js` or `ai/client.js`.
2. Nothing consumed the output. `cv-generator.js` loads `base-cv.json` and
   `activity-summary.json` only; the renderer never read `ai-enhancements.json`.
   The hallucination detector treated the current proposal schema as "no AI
   content" and validated `base-cv.json` directly.
3. A replacement exists and is in use: `data/career-spine.json` holds 51 bounded
   claims with VERIFIED/QUALIFIED/RETIRED/UNRESOLVED status and evidence refs;
   candidate evidence arrives from `adrianwedd/job-search` and is promoted by
   review; `content-guardian.js`, `keyword-scorer.js` and
   `tests/career-spine.test.js` enforce it.

Repairing run-identity binding (the approach in draft PR #400) would have
restored a pipeline that no longer had a purpose, so the defect was removed with
its machinery instead.

## What was removed

- `enhance.js`, `verify-proposals.js`, `verify-proposals.test.js`,
  `ai/client.js` and the `ai/` directory.
- The `enhance`/`verify` npm scripts, the jsdoc entries, and the proposal
  branch of the hallucination detector (which now only validates the curated
  record).
- `AI_PROVIDER`/`AI_MODEL` from the workflow, and the SUCCESS/APPLIED commit
  branch that only proposals could trigger.
- `data/ai-enhancements.json`, moved to
  `docs/history/ai-enhancements-2026-11-17.json` as the last recorded proposal
  run (status FAILED, so it was never a success artifact to preserve).

## What remains

- The workflow keeps an explicit proposal stage that reports `RETIRED`, so the
  pipeline's stage semantics stay honest rather than silently losing a stage.
- The validation gate is unchanged: JSON assertions, content detection,
  content guardian, keyword floor.
- `data/proposal-review.json` may linger as an untracked, gitignored artifact
  from the last run; nothing reads it. It can be deleted at any time.

## Reviving it

Do not restore the scripts from history without a current purpose and an
owner. Any future automated prose path must (a) write run-identifying metadata,
(b) verify that identity before applying anything, (c) treat interruption as
failure, and (d) keep `base-cv.json` subject to the career-spine rules.
