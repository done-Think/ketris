import { describe, expect, it } from 'vitest'

import { slugifyTenantName } from '../../utils/tenant-slug'

describe('slugifyTenantName', () => {
  it('removes accents, replaces symbols and spaces with hyphens and uses lowercase', () => {
    expect(slugifyTenantName('Imobiliária São João & Filhos')).toBe('imobiliaria-sao-joao-filhos')
    expect(slugifyTenantName('  ACME   Imóveis  ')).toBe('acme-imoveis')
    expect(slugifyTenantName('Casa 123 -- Ltda.')).toBe('casa-123-ltda')
  })

  it('returns empty when no letter or digit is left', () => {
    expect(slugifyTenantName('')).toBe('')
    expect(slugifyTenantName('!!!')).toBe('')
  })
})
