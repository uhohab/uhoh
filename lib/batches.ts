// Keep only a handful of operations in flight, even when a page holds many encrypted records.
export async function inBatches<Item, Result>(items: Item[], read: (item: Item) => Result) {
  const size = 8;
  const results: Awaited<Result>[] = [];
  for (let i = 0; i < items.length; i += size)
    results.push(...(await Promise.all(items.slice(i, i + size).map(read))));
  return results;
}
