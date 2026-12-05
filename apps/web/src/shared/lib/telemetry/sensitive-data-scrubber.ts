const filtered = '[Filtered]'
const maxDepth = 20

const sensitiveKey =
  /pass(?:word|wd)?|senha|token|secret|authorization|cookie|cpf|email|apikey|accesskey|privatekey|credential|signature|verifier/

const emailPattern = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi
const cpfPattern = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g
const bearerPattern = /\b(Bearer|Basic)\s+[a-z0-9._~+/-]+=*/gi

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function isSensitiveTelemetryKey(key: string): boolean {
  return sensitiveKey.test(normalizeKey(key))
}

function scrubText(value: string): string {
  return value
    .replace(bearerPattern, '$1 [Filtered]')
    .replace(emailPattern, filtered)
    .replace(cpfPattern, filtered)
}

function scrubValue(value: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (typeof value === 'string') return scrubText(value)
  if (!value || typeof value !== 'object') return value
  if (value instanceof Date) return value
  if (seen.has(value) || depth > maxDepth) return filtered
  seen.add(value)
  if (Array.isArray(value)) return value.map((entry) => scrubValue(entry, seen, depth + 1))
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      isSensitiveTelemetryKey(key) ? filtered : scrubValue(entry, seen, depth + 1),
    ]),
  )
}

/**
 * Generic privacy scrubber for server telemetry (DTK-262). It redacts values stored under
 * sensitive keys (password, token, secret, authorization, cookie, cpf, email...) and masks
 * e-mail addresses, formatted CPFs and bearer credentials inside strings, so a mapped or unmapped
 * error never carries them to Sentry. Local variables are also disabled in the Sentry init.
 */
export function scrubSensitiveTelemetry<T>(value: T): T {
  return scrubValue(value, new WeakSet(), 0) as T
}

type Filter<T> = (item: T) => T | null

function scrubAfter<T>(filter: Filter<T>): Filter<T> {
  return (item) => {
    const kept = filter(item)
    return kept === null ? null : scrubSensitiveTelemetry(kept)
  }
}

interface TelemetryHooks<Event, Transaction, Breadcrumb, Log> {
  beforeSend: Filter<Event>
  beforeSendTransaction: Filter<Transaction>
  beforeBreadcrumb: Filter<Breadcrumb>
  beforeSendLog: Filter<Log>
  beforeSendSpan: <Span>(span: Span) => Span
}

/** Runs every existing telemetry filter first, then scrubs whatever it kept. */
export function withSensitiveDataScrubbing<Event, Transaction, Breadcrumb, Log>(
  hooks: TelemetryHooks<Event, Transaction, Breadcrumb, Log>,
): TelemetryHooks<Event, Transaction, Breadcrumb, Log> {
  return {
    beforeSend: scrubAfter(hooks.beforeSend),
    beforeSendTransaction: scrubAfter(hooks.beforeSendTransaction),
    beforeBreadcrumb: scrubAfter(hooks.beforeBreadcrumb),
    beforeSendLog: scrubAfter(hooks.beforeSendLog),
    beforeSendSpan: (span) => scrubSensitiveTelemetry(hooks.beforeSendSpan(span)),
  }
}
