import { createTranslator } from 'next-intl'

import type { AppLocale } from '@/i18n/types/locale.types'
import type { SendEmailInput } from '@server/shared/email/mailer.port'

const colors = {
  page: '#F7F8FA',
  card: '#FFFFFF',
  accent: '#F30274',
  title: '#212631',
  body: '#505C6F',
  muted: '#617086',
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export interface ContractRentAdjustmentEmailInput {
  locale: AppLocale
  partyName: string
  contractCode: string
  propertyTitle: string
  previousAmount: number
  newAmount: number
  effectiveFrom: Date
  reason: string | null
}

export async function buildContractRentAdjustmentEmail(
  input: ContractRentAdjustmentEmailInput,
): Promise<Omit<SendEmailInput, 'to'>> {
  const messages = (await import(`@/i18n/messages/${input.locale}/contracts.json`)).default
  const t = createTranslator({
    locale: input.locale,
    messages,
    namespace: 'rentAdjustmentEmail',
  })
  const currency = (value: number) =>
    new Intl.NumberFormat(input.locale, { style: 'currency', currency: 'BRL' }).format(value)
  const values = {
    name: input.partyName,
    code: input.contractCode,
    property: input.propertyTitle,
    previous: currency(input.previousAmount),
    amount: currency(input.newAmount),
    date: new Intl.DateTimeFormat(input.locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
      input.effectiveFrom,
    ),
  }
  const lines = [t('intro', values), t('values', values), t('effective', values)]
  if (input.reason) lines.push(t('reason', { reason: input.reason }))
  lines.push(t('charges'), t('questions'))
  const text = [t('greeting', values), ...lines, t('team')].join('\n\n')
  const paragraphs = lines
    .map(
      (line) =>
        `<p style="margin:0 0 16px; color:${colors.body}; font-size:15px; line-height:1.6;">${escapeHtml(line)}</p>`,
    )
    .join('\n            ')
  const html = `<!DOCTYPE html>
<html lang="${input.locale}">
  <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
  <body style="margin:0; padding:32px 16px; background-color:${colors.page}; font-family:Arial, Helvetica, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px; width:100%; background-color:${colors.card}; border-radius:12px; border-top:4px solid ${colors.accent};">
          <tr><td style="padding:32px;">
            <h1 style="margin:0 0 20px; color:${colors.title}; font-size:24px;">${escapeHtml(t('title', values))}</h1>
            <p style="margin:0 0 16px; color:${colors.body}; font-size:15px; line-height:1.6;">${escapeHtml(t('greeting', values))}</p>
            ${paragraphs}
            <p style="margin:8px 0 0; color:${colors.title}; font-size:15px; font-weight:700;">${escapeHtml(t('team'))}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
  return { subject: t('subject', values), html, text }
}
