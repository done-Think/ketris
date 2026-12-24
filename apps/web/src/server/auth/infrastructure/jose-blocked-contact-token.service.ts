import { jwtVerify, SignJWT } from 'jose'

import { blockedContactTokenClaimsSchema } from '../schemas/blocked-contact-token.schema'

import { InvalidBlockedContactTokenError } from '../domain/errors'
import type {
  BlockedContactClaims,
  BlockedContactTokenService,
} from '../application/ports/blocked-contact-token.port'

const BLOCKED_CONTACT_TOKEN_PURPOSE = 'blocked-contact'
const BLOCKED_CONTACT_TOKEN_TTL_MINUTES = 15

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_TOKEN_SECRET

  if (!secret) {
    throw new Error(
      'AUTH_TOKEN_SECRET não configurado. Defina em apps/web/.env (ver .env.example).',
    )
  }

  return new TextEncoder().encode(secret)
}

export class JoseBlockedContactTokenService implements BlockedContactTokenService {
  async issue(userId: string): Promise<string> {
    return new SignJWT({ purpose: BLOCKED_CONTACT_TOKEN_PURPOSE })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${BLOCKED_CONTACT_TOKEN_TTL_MINUTES}m`)
      .sign(getSecretKey())
  }

  async verify(token: string): Promise<BlockedContactClaims> {
    try {
      const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ['HS256'] })

      const claims = blockedContactTokenClaimsSchema.parse(payload)
      return { userId: claims.sub }
    } catch {
      throw new InvalidBlockedContactTokenError()
    }
  }
}
