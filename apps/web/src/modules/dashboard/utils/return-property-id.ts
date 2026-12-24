const PROPERTY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export function returnPropertyIdFrom(value: string | null): string | null {
  return value && PROPERTY_ID_PATTERN.test(value) ? value : null
}
