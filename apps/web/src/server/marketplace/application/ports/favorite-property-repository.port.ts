import type {
  FavoritePropertyEntry,
  FavoritePropertyKey,
  FavoritePropertyOwner,
  SavedFavoriteProperty,
} from '../../types/favorite-property'

export interface FavoritePropertyRepository {
  list(owner: FavoritePropertyOwner, limit: number): Promise<FavoritePropertyEntry[]>
  find(key: FavoritePropertyKey): Promise<SavedFavoriteProperty | null>
  saveWithinLimit(key: FavoritePropertyKey, limit: number): Promise<SavedFavoriteProperty | null>
  remove(key: FavoritePropertyKey): Promise<void>
}
