export interface BlockedAccountState {
  contactToken: string
}

export interface LoginBlockedAccountProps {
  contactToken: string
  onBack: () => void
}

export interface BlockedAccountContactFormProps {
  contactToken: string
}

export interface BlockedContactFormValues {
  subject: string
  message: string
}

export type BlockedContactSchemaMessageKey = 'required' | 'subjectTooLong' | 'messageTooLong'
