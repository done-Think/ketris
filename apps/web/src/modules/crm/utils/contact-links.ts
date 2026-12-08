import { digitsOnly } from '@shared/lib/utils/digits'

export function getWhatsAppUrl(phone: string) {
  const digits = digitsOnly(phone)
  return `https://wa.me/${digits.length === 10 || digits.length === 11 ? '55' + digits : digits}`
}
