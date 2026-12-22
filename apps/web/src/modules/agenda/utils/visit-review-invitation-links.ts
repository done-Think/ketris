import { digitsOnly } from '@shared/lib/utils/digits'

export function visitReviewWhatsAppUrl(phone: string, message: string): string | null {
  const digits = digitsOnly(phone)
  if (digits.length < 10) return null
  const number = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}
