/** Remove only erased provenance; keep unrelated migration history for recovery. */
export function scrubFutureSources<T>(value: T, ids: Set<string>): T {
  const visit = (item: unknown): unknown => {
    if (Array.isArray(item))
      return item
        .filter(
          (v) =>
            !(
              v &&
              typeof v === 'object' &&
              'source' in v &&
              v.source === 'entry' &&
              'id' in v &&
              ids.has(String(v.id))
            ),
        )
        .map(visit);
    if (!item || typeof item !== 'object') return item;
    return Object.fromEntries(
      Object.entries(item).flatMap(([key, v]) => {
        if (
          ['sourceEntryId', 'resultEntryId', 'pastEntryId'].includes(key) &&
          typeof v === 'string' &&
          ids.has(v)
        )
          return [];
        if (
          ['sourceEntryIds', 'evidenceEntryIds', 'derivedFromEntryIds'].includes(key) &&
          Array.isArray(v)
        )
          return [[key, v.filter((id) => !ids.has(id))]];
        return [[key, visit(v)]];
      }),
    );
  };
  return visit(value) as T;
}
