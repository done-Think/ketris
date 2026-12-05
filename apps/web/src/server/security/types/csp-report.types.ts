export type CspViolation = {
  directive: string
  source: string
  area: 'login' | 'dashboard' | 'public'
  disposition: 'report' | 'enforce'
}
