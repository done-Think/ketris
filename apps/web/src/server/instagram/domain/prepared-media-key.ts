export function instagramJobMediaPrefix(tenantId: string, jobId: string) {
  return `instagram/${tenantId}/${jobId}/`
}

export function legacyInstagramJobMediaPrefix(tenantId: string, jobId: string) {
  return `properties/${tenantId}/instagram/${jobId}/`
}

export function instagramRunMediaPrefix(tenantId: string, jobId: string, runId: string) {
  return `${instagramJobMediaPrefix(tenantId, jobId)}${runId}/`
}

export function instagramPreparedMediaKey(
  tenantId: string,
  jobId: string,
  runId: string,
  index: number,
) {
  return `${instagramRunMediaPrefix(tenantId, jobId, runId)}${index}.jpg`
}
