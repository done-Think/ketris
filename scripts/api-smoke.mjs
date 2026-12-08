#!/usr/bin/env node
// Smoke test do contrato HTTP: lê /api/docs/openapi.json, autentica com contas de teste e chama
// TODAS as operações documentadas, conferindo se o status devolvido está documentado e se o corpo
// JSON respeita o schema. Só para ambiente local/teste — nunca aponte para produção.
//
// Leituras (GET) usam IDs reais descobertos nas listagens. Escritas (POST/PUT/PATCH/DELETE) são
// sondas sem efeito: IDs inexistentes e corpo vazio, para exercitar validação (400) e 404 sem
// alterar dados. Operações sem ID nem corpo obrigatório ficam de fora, exceto as listadas como
// seguras.
//
// Uso: API_SMOKE_BASE_URL=http://localhost:3000 \
//      API_SMOKE_TENANT_EMAIL=... API_SMOKE_TENANT_PASSWORD=... \
//      API_SMOKE_PLATFORM_EMAIL=... API_SMOKE_PLATFORM_PASSWORD=... node scripts/api-smoke.mjs

const METHODS = ['get', 'post', 'put', 'patch', 'delete']
const MISSING_ID = 'smoke-inexistente'
const CONTRACT_HEADER = 'X-Ketris-Api-Version'
// Escritas sem ID e sem corpo obrigatório que alteram estado real (publicar perfil, sair etc.).
const SKIPPED = new Set([
  'POST /session/logout',
  'POST /marketplace/profiles/agency/publish',
  'POST /marketplace/profiles/agency/unpublish',
  'POST /marketplace/profiles/broker/publish',
  'POST /marketplace/profiles/broker/unpublish',
  'POST /instagram/oauth/start',
  'DELETE /instagram/connection',
])

function resolveRef(spec, ref) {
  return ref
    .replace(/^#\//, '')
    .split('/')
    .reduce((node, key) => node?.[key], spec)
}

export function validateSchema(spec, schema, value, at = '$', errors = []) {
  if (!schema) return errors
  if (schema.$ref) return validateSchema(spec, resolveRef(spec, schema.$ref), value, at, errors)
  if (schema.allOf) {
    for (const part of schema.allOf) validateSchema(spec, part, value, at, errors)
    return errors
  }
  const alternatives = schema.anyOf ?? schema.oneOf
  if (alternatives) {
    if (value === null && schema.nullable) return errors
    if (!alternatives.some((part) => validateSchema(spec, part, value, at, []).length === 0))
      errors.push(`${at}: não corresponde a nenhuma alternativa`)
    return errors
  }
  if (value === null || value === undefined) {
    if (value === null && !schema.nullable && schema.type) errors.push(`${at}: null não permitido`)
    return errors
  }
  if (schema.enum && !schema.enum.includes(value))
    errors.push(`${at}: ${JSON.stringify(value)} fora do enum`)
  switch (schema.type) {
    case 'object':
      if (typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`${at}: esperado objeto`)
        break
      }
      for (const key of schema.required ?? [])
        if (!(key in value)) errors.push(`${at}.${key}: obrigatório ausente`)
      for (const [key, child] of Object.entries(schema.properties ?? {}))
        if (key in value) validateSchema(spec, child, value[key], `${at}.${key}`, errors)
      break
    case 'array':
      if (!Array.isArray(value)) errors.push(`${at}: esperado array`)
      else
        value
          .slice(0, 20)
          .forEach((item, i) => validateSchema(spec, schema.items, item, `${at}[${i}]`, errors))
      break
    case 'string':
      if (typeof value !== 'string') errors.push(`${at}: esperado string`)
      break
    case 'integer':
      if (!Number.isInteger(value)) errors.push(`${at}: esperado inteiro`)
      break
    case 'number':
      if (typeof value !== 'number') errors.push(`${at}: esperado número`)
      break
    case 'boolean':
      if (typeof value !== 'boolean') errors.push(`${at}: esperado boolean`)
      break
  }
  return errors
}

function firstId(value) {
  if (Array.isArray(value)) {
    for (const item of value)
      if (item && typeof item === 'object' && typeof item.id === 'string') return item.id
    return null
  }
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) {
      const id = firstId(child)
      if (id) return id
    }
  }
  return null
}

export async function runApiSmoke({
  baseUrl = '',
  accounts,
  fetchImpl = fetch,
  log = () => {},
  delayMs = 250,
  only,
}) {
  const spec = await (await fetchImpl(`${baseUrl}/api/docs/openapi.json`)).json()
  const version = spec.info.version.split('.')[0]
  const call = async (method, pathname, { token, body, form, query } = {}) => {
    const headers = { [CONTRACT_HEADER]: version, Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`
    let payload
    if (form) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded'
      payload = new URLSearchParams(form).toString()
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(body)
    }
    // Respeita API_RATE_LIMIT_MAX (300/min por padrão), compartilhado com o resto do ambiente.
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs))
    const url = `${baseUrl}/api${pathname}${query ? `?${new URLSearchParams(query)}` : ''}`
    const started = Date.now()
    const response = await fetchImpl(url, {
      method: method.toUpperCase(),
      headers,
      body: payload,
      redirect: 'manual',
    })
    const text = await response.text()
    let json
    try {
      json = text ? JSON.parse(text) : undefined
    } catch {
      json = undefined
    }
    return {
      status: response.status || 0,
      type: response.type,
      json,
      text,
      ms: Date.now() - started,
      headers: response.headers,
    }
  }

  const tokens = {}
  if (accounts.tenant) {
    const login = await call('post', '/auth/login', { body: accounts.tenant })
    tokens.tenant = login.json?.accessToken
    if (!tokens.tenant)
      throw new Error(`Login do tenant falhou (${login.status}): ${login.text.slice(0, 200)}`)
  }
  if (accounts.platform) {
    const login = await call('post', '/platform/login', { body: accounts.platform })
    tokens.platform = login.json?.accessToken
    if (!tokens.platform)
      throw new Error(`Login da plataforma falhou (${login.status}): ${login.text.slice(0, 200)}`)
  }

  const operations = Object.entries(spec.paths).flatMap(([pathname, item]) =>
    METHODS.filter((method) => item[method]).map((method) => ({
      method,
      pathname,
      operation: item[method],
    })),
  )
  const tokenFor = ({ pathname, operation }) => {
    if (!operation.security?.length) return undefined
    return pathname.startsWith('/platform/') ? tokens.platform : tokens.tenant
  }

  // Descobre IDs reais a partir das listagens GET sem parâmetros de caminho.
  const ids = {}
  for (const op of operations)
    if (op.method === 'get' && !op.pathname.includes('{')) {
      const response = await call('get', op.pathname, { token: tokenFor(op) })
      const id = response.status === 200 ? firstId(response.json) : null
      if (id) ids[op.pathname] = id
    }
  const fillPath = (pathname, real) => {
    let prefix = ''
    return pathname
      .split('/')
      .map((segment) => {
        const value = /^\{.+\}$/.test(segment)
          ? real
            ? (ids[prefix] ?? MISSING_ID)
            : MISSING_ID
          : segment
        if (segment) prefix += `/${segment}`
        prefix = prefix.replace(/\{[^}]+\}$/, value)
        return value
      })
      .join('/')
  }

  const results = []
  for (const op of operations) {
    const label = `${op.method.toUpperCase()} ${op.pathname}`
    if (only && !only.includes(label)) continue
    const hasParams = op.pathname.includes('{')
    const bodyRequired = Boolean(op.operation.requestBody)
    if (op.method !== 'get' && (SKIPPED.has(label) || (!hasParams && !bodyRequired))) {
      results.push({ label, outcome: 'skip', note: 'escrita sem alvo seguro' })
      continue
    }
    if (op.operation.security?.length && !tokenFor(op)) {
      results.push({ label, outcome: 'skip', note: 'sem conta de teste para este escopo' })
      continue
    }
    const real = op.method === 'get'
    const pathname = fillPath(op.pathname, real)
    const formSchema = op.operation.requestBody?.content?.['application/x-www-form-urlencoded']
    const response = await call(op.method, pathname, {
      token: tokenFor(op),
      body: op.method === 'get' || formSchema ? undefined : bodyRequired ? {} : undefined,
      form: formSchema ? {} : undefined,
    })
    const documented =
      op.operation.responses[String(response.status)] ?? op.operation.responses.default
    const problems = []
    if (response.type === 'opaqueredirect') {
      if (!Object.keys(op.operation.responses).some((code) => code.startsWith('3')))
        problems.push('redirecionamento não documentado')
    } else if (!documented)
      problems.push(
        `status ${response.status} não documentado (${Object.keys(op.operation.responses).join(', ')})`,
      )
    else {
      const schema = documented.content?.['application/json']?.schema
      if (schema && response.json !== undefined)
        problems.push(...validateSchema(spec, schema, response.json).slice(0, 5))
      else if (schema && response.status !== 204 && !response.text)
        problems.push('corpo JSON documentado, mas resposta vazia')
    }
    if (response.status >= 500 && response.status !== 503)
      problems.push(`erro de servidor ${response.status}`)
    results.push({
      label,
      url: pathname,
      status: response.status,
      ms: response.ms,
      outcome: problems.length ? 'fail' : 'pass',
      note: problems.join('; ') || (response.json?.error?.code ?? ''),
    })
    log(`${problems.length ? '✗' : '✓'} ${label} → ${response.status} ${problems.join('; ')}`)
  }
  const summary = results.reduce(
    (acc, r) => ({ ...acc, [r.outcome]: (acc[r.outcome] ?? 0) + 1 }),
    {},
  )
  return { summary, results, ids }
}

const isCli =
  typeof process !== 'undefined' &&
  process.argv?.[1] &&
  import.meta.url === `file://${process.argv[1]}`
if (isCli) {
  const env = process.env
  const base = env.API_SMOKE_BASE_URL ?? 'http://localhost:3000'
  if (
    !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(base) &&
    env.API_SMOKE_ALLOW_REMOTE !== '1'
  ) {
    console.error(
      `Recusado: ${base} não é local. Use API_SMOKE_ALLOW_REMOTE=1 só em ambiente de teste.`,
    )
    process.exit(1)
  }
  const pair = (prefix) =>
    env[`${prefix}_EMAIL`] && env[`${prefix}_PASSWORD`]
      ? { email: env[`${prefix}_EMAIL`], password: env[`${prefix}_PASSWORD`] }
      : undefined
  const { summary, results } = await runApiSmoke({
    baseUrl: base,
    accounts: { tenant: pair('API_SMOKE_TENANT'), platform: pair('API_SMOKE_PLATFORM') },
    log: env.API_SMOKE_VERBOSE ? console.log : () => {},
    delayMs: Number(env.API_SMOKE_DELAY_MS ?? 250),
  })
  for (const r of results.filter((r) => r.outcome === 'fail'))
    console.log(`✗ ${r.label} → ${r.status} ${r.note}`)
  console.log(JSON.stringify(summary))
  process.exit(summary.fail ? 1 : 0)
}
