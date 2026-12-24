import { digitsOnly } from '@shared/lib/utils/digits'
import { isValidCpf } from '@shared/schemas/cpf-schema'

import { REVIEW_BLOCKED_TERMS } from './review-blocked-terms'

export const REVIEW_CONTENT_FLAGS = ['PROFANITY', 'PHONE', 'EMAIL', 'CPF', 'LINK'] as const

export type ReviewContentFlag = (typeof REVIEW_CONTENT_FLAGS)[number]

const EMAIL_PATTERN = /[^\s@]+@[^\s@]+\.[a-z]{2,}/gi
const URL_PATTERN = /\bhttps?:\/\/\S+|\bwww\.\S+/i
const LINK_TLDS = ['com', 'net', 'org', 'br', 'io', 'info', 'biz', 'co', 'ly', 'xyz']
const WORD_LIKE_LINK_TLDS = ['me', 'app', 'link', 'site', 'online', 'store']
const LOWERCASE_DOMAIN_PATTERN = bareDomainPattern('[A-Za-z0-9-]', '[a-z]', (tld) => tld)
const UPPERCASE_DOMAIN_PATTERN = bareDomainPattern('[A-Z0-9-]', '[A-Z]', (tld) => tld.toUpperCase())
const NUMBER_RUN_PATTERN = /\+?\d[\d\s().-]{6,}\d/g
const CPF_FORMAT_PATTERN = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/
const WORD_PATTERN = /[a-z0-9]+/g
const BLOCKED_TERMS = new Set(REVIEW_BLOCKED_TERMS)
const BRAZIL_COUNTRY_CODE = '55'

function bareDomainPattern(
  label: string,
  letter: string,
  tldCase: (tld: string) => string,
): RegExp {
  const tlds = LINK_TLDS.map(tldCase).join('|')
  const wordLikeTlds = WORD_LIKE_LINK_TLDS.map(tldCase).join('|')
  return new RegExp(
    `\\b${label}+\\.(?:(?:${tlds})(?:\\.${letter}{2})?\\b|(?:${wordLikeTlds})(?:\\.${letter}{2}\\b|/))`,
  )
}

function stripDiacritics(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

function normalizeText(text: string): string {
  return stripDiacritics(text).toLowerCase()
}

function hasLink(text: string, withoutEmails: string): boolean {
  const casedWithoutEmails = stripDiacritics(text).replace(EMAIL_PATTERN, ' ')
  return (
    URL_PATTERN.test(withoutEmails) ||
    LOWERCASE_DOMAIN_PATTERN.test(casedWithoutEmails) ||
    UPPERCASE_DOMAIN_PATTERN.test(casedWithoutEmails)
  )
}

function hasValidAreaCode(digits: string): boolean {
  return /^[1-9][1-9]/.test(digits)
}

function nationalDigits(digits: string): string {
  return (digits.length === 12 || digits.length === 13) && digits.startsWith(BRAZIL_COUNTRY_CODE)
    ? digits.slice(BRAZIL_COUNTRY_CODE.length)
    : digits
}

function isPhoneNumber(digits: string): boolean {
  const national = nationalDigits(digits)
  if (national.length === 10 || national.length === 11) return hasValidAreaCode(national)

  return national.length === 9 && national.startsWith('9')
}

function numberFlags(text: string): ReviewContentFlag[] {
  const flags = new Set<ReviewContentFlag>()
  for (const [run] of text.matchAll(NUMBER_RUN_PATTERN)) {
    const digits = digitsOnly(run)
    if (digits.length === 11 && isValidCpf(digits)) flags.add('CPF')
    else if (!CPF_FORMAT_PATTERN.test(run.trim()) && isPhoneNumber(digits)) flags.add('PHONE')
  }
  return [...flags]
}

function hasBlockedTerm(normalized: string): boolean {
  return [...normalized.matchAll(WORD_PATTERN)].some(([word]) => BLOCKED_TERMS.has(word))
}

export function detectReviewContentFlags(text: string | null | undefined): ReviewContentFlag[] {
  if (!text?.trim()) return []

  const normalized = normalizeText(text)
  const withoutEmails = normalized.replace(EMAIL_PATTERN, ' ')
  const found = new Set<ReviewContentFlag>(numberFlags(withoutEmails))
  if (hasBlockedTerm(withoutEmails)) found.add('PROFANITY')
  if (withoutEmails !== normalized) found.add('EMAIL')
  if (hasLink(text, withoutEmails)) found.add('LINK')

  return REVIEW_CONTENT_FLAGS.filter((flag) => found.has(flag))
}
