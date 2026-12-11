import { InstagramError } from '../../domain/errors'
import type { InstagramDeletionStatus } from '../../types/instagram'
import type { InstagramRepository } from '../ports/instagram-repository.port'

export class GetInstagramDeletionStatusUseCase {
  constructor(private readonly repository: InstagramRepository) {}

  async execute(code: string): Promise<InstagramDeletionStatus> {
    const request = await this.repository.deletionRequest(code)
    if (!request)
      throw new InstagramError('INSTAGRAM_INVALID_RECEIPT', 'Comprovante inválido.', 404)
    return {
      code: request.code,
      status: request.status === 'COMPLETED' ? 'completed' : 'pending',
      requestedAt: request.createdAt,
      completedAt: request.completedAt,
    }
  }
}
