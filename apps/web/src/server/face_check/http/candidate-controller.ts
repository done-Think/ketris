import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { faceCheckCandidateContainer } from '../candidate-container'
import { requireFaceCheckCandidate } from '../require-face-check-candidate'
import { buildCandidateCaptureUrl } from './capture-url'
import { withFaceCheckErrors } from './with-face-check-errors'

export const faceCheckAccessHandler = withFaceCheckErrors(async (request: NextRequest) => {
  const candidate = await requireFaceCheckCandidate(request)
  return NextResponse.json(await faceCheckCandidateContainer().access.execute(candidate))
})

export const myFaceCheckVerificationsHandler = withFaceCheckErrors(async (request: NextRequest) => {
  const candidate = await requireFaceCheckCandidate(request)
  return NextResponse.json(
    await faceCheckCandidateContainer().listMyVerifications.execute(candidate, (_token, id) =>
      buildCandidateCaptureUrl(request, id),
    ),
  )
})

export const myFaceCheckVerificationsCountHandler = withFaceCheckErrors(
  async (request: NextRequest) => {
    const candidate = await requireFaceCheckCandidate(request)
    return NextResponse.json(
      await faceCheckCandidateContainer().countMyVerifications.execute(candidate),
    )
  },
)
