'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateInstagram } from './use-instagram'

const resultParam = 'instagram'

export function useInstagramOAuthResult() {
  const client = useQueryClient()
  const result = useSearchParams().get(resultParam)
  const [outcome, setOutcome] = useState(result)
  if (result && result !== outcome) setOutcome(result)
  useEffect(() => {
    if (!result) return
    void invalidateInstagram(client)
    const url = new URL(window.location.href)
    url.searchParams.delete(resultParam)
    window.history.replaceState(window.history.state, '', url)
  }, [client, result])
  return { failed: outcome === 'error', dismiss: () => setOutcome(null) }
}
