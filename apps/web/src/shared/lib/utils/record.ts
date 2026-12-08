export function mapRecordValues<Key extends string, Value, Result>(
  record: Readonly<Record<Key, Value>>,
  map: (value: Value, key: Key) => Result,
): Record<Key, Result> {
  const result = {} as Record<Key, Result>
  for (const key in record) result[key] = map(record[key], key)
  return result
}

export async function resolveRecordValues<Key extends string, Value>(
  record: Readonly<Record<Key, Promise<Value>>>,
): Promise<Record<Key, Value>> {
  const keys: Key[] = []
  for (const key in record) keys.push(key)
  const values = await Promise.all(keys.map((key) => record[key]))
  return mapRecordValues(record, (_, key) => values[keys.indexOf(key)])
}
