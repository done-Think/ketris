export function isFirstUseEmptyList(isEmpty: boolean, search: string, filter: string): boolean {
  return isEmpty && search.trim() === '' && filter === 'ALL'
}
