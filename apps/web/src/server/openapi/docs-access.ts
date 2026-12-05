import { NotFoundError } from '@server/shared/errors'

export function assertApiDocsPublished(): void {
  const production =
    process.env.NEXT_PUBLIC_ENV === 'production' && process.env.VERCEL_ENV !== 'preview'
  if (production) throw new NotFoundError()
}
