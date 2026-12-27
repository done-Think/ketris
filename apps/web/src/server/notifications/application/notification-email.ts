import { createTranslator } from 'next-intl'

import type { AppLocale } from '@/i18n/types/locale.types'
import type { SendEmailInput } from '@server/shared/email/mailer.port'

import { notificationMessageKeys } from '../domain/notification-kind'
import type { NotificationKind, NotificationParams } from '../domain/notification-kind'

const colors = {
  page: '#F7F8FA',
  card: '#FFFFFF',
  accent: '#CC0261',
  title: '#212631',
  body: '#4A5568',
  muted: '#586478',
  star: '#FFC107',
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const REVIEW_SCORES = [1, 2, 3, 4, 5] as const

function buildScoreRow(link: string, hint: string): string {
  const stars = REVIEW_SCORES.map((score) => {
    const url = new URL(link)
    url.searchParams.set('score', String(score))
    return `<a href="${escapeHtml(url.toString())}" aria-label="${score}" style="color:${colors.star}; font-size:34px; text-decoration:none; padding:0 4px;">&#9733;</a>`
  }).join('')
  return `            <p style="margin:0 0 6px; color:${colors.muted}; font-size:13px; text-align:center;">${escapeHtml(hint)}</p>
            <p style="margin:0 0 24px; text-align:center;">${stars}</p>
`
}

export async function buildNotificationEmail(input: {
  locale: AppLocale
  kind: NotificationKind
  params: NotificationParams
  recipientName: string
  link: string
  ratingInvite?: boolean
}): Promise<Omit<SendEmailInput, 'to'>> {
  const messages = (await import(`@/i18n/messages/${input.locale}/dashboard.json`)).default
  const t = createTranslator({
    locale: input.locale,
    messages,
    namespace: 'notificationsCenter',
  })
  const translate = t as (key: string, values?: Record<string, string>) => string
  const key = notificationMessageKeys[input.kind]
  const values = { ...input.params, name: input.recipientName }
  const title = translate(`events.${key}.title`, values)
  const message = translate(`events.${key}.message`, values)
  const cta = translate(input.ratingInvite ? 'email.rateCta' : 'email.cta')
  const greeting = translate('email.greeting', values)
  const footer = translate(input.ratingInvite ? 'email.rateFooter' : 'email.footer')
  const scoreRow = input.ratingInvite ? buildScoreRow(input.link, translate('email.scoreHint')) : ''

  const text = [greeting, message, `${cta}: ${input.link}`, footer].join('\n\n')
  const html = `<!DOCTYPE html>
<html lang="${input.locale}">
  <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
  <body style="margin:0; padding:32px 16px; background-color:${colors.page}; font-family:Arial, Helvetica, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px; width:100%; background-color:${colors.card}; border-radius:12px; border-top:4px solid ${colors.accent};">
          <tr><td style="padding:32px;">
            <h1 style="margin:0 0 20px; color:${colors.title}; font-size:22px;">${escapeHtml(title)}</h1>
            <p style="margin:0 0 12px; color:${colors.body}; font-size:15px; line-height:1.6;">${escapeHtml(greeting)}</p>
            <p style="margin:0 0 24px; color:${colors.body}; font-size:15px; line-height:1.6;">${escapeHtml(message)}</p>
${scoreRow}            <p style="margin:0 0 24px;"><a href="${escapeHtml(input.link)}" style="display:inline-block; padding:12px 24px; border-radius:8px; background-color:${colors.accent}; color:#FFFFFF; font-weight:700; text-decoration:none;">${escapeHtml(cta)}</a></p>
            <p style="margin:0; color:${colors.muted}; font-size:13px;">${escapeHtml(footer)}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`

  return { subject: title, html, text }
}
