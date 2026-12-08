export function maskCpf(digits: string) {
  return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`
}
