import type { SendEmailInput } from '@server/shared/email/mailer.port'

import type { BlockedAccountMessageDetails } from '../types/blocked-contact'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function singleLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export function buildBlockedAccountMessageEmail(
  details: BlockedAccountMessageDetails,
): Omit<SendEmailInput, 'to' | 'replyTo'> {
  const rows: [string, string][] = [
    ['Usuário', details.userName],
    ['E-mail', details.userEmail],
    ['Papel', details.userRole],
    ['Conta', details.tenantName],
    ['Slug', details.tenantSlug],
    ['ID da conta', details.tenantId],
    ['Assunto', details.subject],
  ]
  const htmlRows = rows
    .map(([label, value]) => `<tr><th align="left">${label}</th><td>${escapeHtml(value)}</td></tr>`)
    .join('')
  const message = escapeHtml(details.message).replace(/\n/g, '<br>')

  return {
    subject: `[Conta bloqueada] ${details.tenantSlug} - ${singleLine(details.subject)}`,
    html: `<p>Mensagem enviada pela tela de conta bloqueada.</p><table>${htmlRows}</table><p>${message}</p>`,
    text: [
      'Mensagem enviada pela tela de conta bloqueada.',
      '',
      ...rows.map(([label, value]) => `${label}: ${value}`),
      '',
      details.message,
    ].join('\n'),
  }
}
