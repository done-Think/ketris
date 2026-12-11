export function apiError(code: string, status = 409) {
  return Object.assign(new Error(code), {
    isAxiosError: true,
    response: { status, data: { error: { code, message: code } } },
  })
}
