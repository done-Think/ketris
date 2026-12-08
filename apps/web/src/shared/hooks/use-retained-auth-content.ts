'use client'

import { useState } from 'react'

export function useRetainedAuthContent(
  authorized: boolean,
  unavailable: boolean,
  loading: boolean,
): boolean {
  const [previouslyAuthorized, setPreviouslyAuthorized] = useState(authorized)
  // Derived during render instead of copying props into state from an effect.
  let retained = previouslyAuthorized
  if (authorized) retained = true
  else if (!unavailable && !loading) retained = false
  if (retained !== previouslyAuthorized) setPreviouslyAuthorized(retained)
  return authorized || (retained && (unavailable || loading))
}
