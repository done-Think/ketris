import { propertiesContainer } from '../container'
import type { CreatePropertyInput } from '../types/use-case-inputs'

export async function importProperty(input: CreatePropertyInput): Promise<string> {
  const property = await propertiesContainer.importPropertyUseCase.execute(input)
  return property.id
}
