# Scrubbed provider dataset

Committed, scrubbed copies of real provider `/models` responses. Consumed by
`src/utils/normalizers/fixture-dataset.test.ts` (snapshots). One file per provider: `{ provider, capturedAt, count, data[] }`, with
`data` sorted by `id`.

## Flow: capture -> scrub -> commit

1. `node scripts/capture-provider-snapshots.cjs` writes raw responses to
   `test-fixtures/providers/` (gitignored, never committed).
2. `npm run build && node scripts/build-fixture-dataset.cjs` extracts the model
   list, scrubs account identifiers, and writes this directory.
3. Commit the regenerated dataset and the updated snapshots.

## Scrubbing

- Emails in account fields (`owned_by`, ...) become `user@example.com`; `user-...`
  and `org-...` ids become `user-REDACTED` / `org-REDACTED`. Placeholders are kept
  (not blanked) so provider-is-an-email style bugs stay visible in snapshots.
- A deny-scan over every string then fails the build on any remaining email, `sk-`/`pk-`
  token, `Bearer` token, or `org-`/`user-` id (fail closed, even in unknown fields).

## Rules

- Do not hand-edit these files. `node scripts/build-fixture-dataset.cjs --check`
  exits 1 if they are out of date relative to the raw captures.
- A refresh invalidates every snapshot; make it
  its own reviewed PR.
