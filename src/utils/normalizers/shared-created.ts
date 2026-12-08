/**
 * Clears a placeholder `created` date that a whole response shares.
 *
 * Some providers send the same timestamp for every model in their `/models`
 * response, such as the time the list was served. That value says nothing about
 * when each model was released, so this sets `created` to `0` (unknown) on every
 * model when the list has at least `minCount` models and all of them share one
 * non-zero `created`.
 *
 * Returns new copies when it clears, and the same array instance otherwise.
 * `useModels` applies it to every fetched response; call it yourself when you
 * normalize a response without `useModels`.
 */
export function clearSharedCreated<T extends { created: number }>(models: T[], minCount = 10): T[] {
  if (models.length === 0 || models.length < minCount) return models
  const first = models[0].created
  if (first === 0 || !models.every((m) => m.created === first)) return models
  return models.map((m) => ({ ...m, created: 0 }))
}
