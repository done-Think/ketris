export interface SendEmailInput {
  to: string
  replyTo?: string
  subject: string
  html: string
  text: string
}

export interface Mailer {
  send(input: SendEmailInput): Promise<void>
}
