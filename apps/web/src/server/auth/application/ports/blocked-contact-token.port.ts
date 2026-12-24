export interface BlockedContactClaims {
  userId: string
}

export interface BlockedContactTokenService {
  issue(userId: string): Promise<string>
  verify(token: string): Promise<BlockedContactClaims>
}
