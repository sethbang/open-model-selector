/**
 * Model families whose vendor is known from the model id alone.
 *
 * The normalizer uses this table only when the response names no usable vendor:
 * no `vendor/` id prefix, and no usable `organization` or `owned_by`. Each row is
 * `[pattern, provider slug]`. The pattern is tested against the id with a leading
 * `models/` removed, and the first matching row wins.
 *
 * How to add a family:
 * 1. Add a row below. Anchor the pattern at the start of the id (`^`) and end it on a
 *    separator (`-`) or the end of the id (`$`), so it can't match another vendor's
 *    model that merely contains the same word. Write the slug in lowercase.
 * 2. Run `npx vitest run --project unit src/utils/normalizers scripts/migration-claims.test.ts`.
 *    These are the tests CI runs against this table. The dataset test fails if the new
 *    row disagrees with a vendor a provider already reports.
 * 3. If the dataset snapshot changes, review the `blankProvider` and `providerValues`
 *    diff, then update it with `-u` on `src/utils/normalizers/fixture-dataset.test.ts`.
 *
 * The table is frozen and never changes at runtime. To name more families in an app,
 * wrap the normalizer and match your own rows when `provider` is `''`.
 */
export const PROVIDER_FAMILIES: ReadonlyArray<readonly [RegExp, string]> = Object.freeze(
  (
    [
      [/^gpt-/i, 'openai'],
      [/^chatgpt-/i, 'openai'],
      [/^o\d+(?:-|$)/i, 'openai'],
      [/^dall-e-/i, 'openai'],
      [/^whisper-/i, 'openai'],
      [/^tts-1(?:-|$)/i, 'openai'],
      // Narrowed to 3-/ada-: other hosts serve non-OpenAI text-embedding-* models.
      [/^text-embedding-(?:3-|ada-)/i, 'openai'],
      [/^omni-moderation-/i, 'openai'],
      [/^sora(?:-|$)/i, 'openai'],
      [/^gemini-/i, 'google'],
      [/^gemma-/i, 'google'],
      [/^imagen-/i, 'google'],
      [/^veo-/i, 'google'],
      [/^lyria-/i, 'google'],
      [/^embedding-/i, 'google'],
      [/^aqa$/i, 'google'],
    ] as Array<readonly [RegExp, string]>
  ).map((row) => Object.freeze(row)),
)

/** The provider slug of the first family whose pattern matches the id, or undefined. */
export function inferProviderFamily(id: string): string | undefined {
  const bare = id.replace(/^models\//, '')
  for (const [pattern, provider] of PROVIDER_FAMILIES) {
    if (pattern.test(bare)) return provider
  }
  return undefined
}
