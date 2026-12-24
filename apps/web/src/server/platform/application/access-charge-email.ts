import { createTranslator } from 'next-intl'

import type { SendEmailInput } from '@server/shared/email/mailer.port'
import { formatCurrency } from '@shared/lib/utils/format'

import type { AccessChargeEmailInput } from '../types/tenant-access-plan'

const colors = {
  page: '#F7F8FA',
  card: '#FFFFFF',
  accent: '#F30274',
  buttonText: '#FFFFFF',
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

function paragraph(text: string): string {
  return `<p style="margin:0 0 16px; color:${colors.body}; font-size:15px; line-height:1.6;">${escapeHtml(text)}</p>`
}

export async function buildAccessChargeEmail(
  input: AccessChargeEmailInput,
): Promise<Omit<SendEmailInput, 'to'>> {
  const messages = (await import(`@/i18n/messages/${input.locale}/dashboard.json`)).default
  const t = createTranslator({ locale: input.locale, messages, namespace: 'plan.chargeEmail' })
  const values = {
    name: input.name,
    value: formatCurrency(input.value, input.locale),
    date: new Intl.DateTimeFormat(input.locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(input.dueDate),
  }
  const summary = t('summary', values)
  const planUrl = escapeHtml(input.planUrl)
  const text = [
    t('greeting', values),
    summary,
    t('instructions'),
    `${t('payNow')}: ${input.planUrl}`,
    t('noDebt'),
    t('team'),
  ].join('\n\n')
  const html = `<!DOCTYPE html>
<html lang="${input.locale}">
  <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
  <body style="margin:0; padding:32px 16px; background-color:${colors.page}; font-family:Arial, Helvetica, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px; width:100%; background-color:${colors.card}; border-radius:12px; border-top:4px solid ${colors.accent};">
          <tr><td style="padding:32px;">
            <h1 style="margin:0 0 20px; color:${colors.title}; font-size:24px;">${escapeHtml(t('title'))}</h1>
            ${paragraph(t('greeting', values))}
            <p style="margin:0 0 16px; color:${colors.title}; font-size:17px; font-weight:700; line-height:1.5;">${escapeHtml(summary)}</p>
            ${paragraph(t('instructions'))}
            <p style="margin:24px 0;">
              <a href="${planUrl}" style="display:inline-block; padding:12px 24px; border-radius:8px; background-color:${colors.accent}; color:${colors.buttonText}; font-size:15px; font-weight:700; text-decoration:none;">${escapeHtml(t('payNow'))}</a>
            </p>
            <p style="margin:0 0 16px; color:${colors.muted}; font-size:13px; line-height:1.5;">${escapeHtml(t('noDebt'))}</p>
            <p style="margin:8px 0 0; color:${colors.title}; font-size:15px; font-weight:700;">${escapeHtml(t('team'))}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
  return { subject: summary, html, text }
}
