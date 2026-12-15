import { fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { setupUser } from '@/test/user-event'
import { InstagramPropertyPanel } from '../../components/InstagramPropertyPanel'
import type { InstagramPropertyPanelProps } from '../../types/instagram'

export const photoUrls = ['/photos/living-room.jpg', '/photos/kitchen.jpg', '/photos/bedroom.jpg']
export const property: InstagramPropertyPanelProps = {
  propertyId: 'property-1',
  published: true,
  images: photoUrls,
  caption: 'Apartment\nCentro\nR$ 2.500',
}

export function loadPhoto(photo: HTMLElement, width = 1200, height = 900) {
  Object.defineProperties(photo, {
    naturalWidth: { configurable: true, value: width },
    naturalHeight: { configurable: true, value: height },
  })
  fireEvent.load(photo)
}

export async function openReview() {
  const user = setupUser()
  renderWithProviders(<InstagramPropertyPanel {...property} />)
  await user.click(screen.getByRole('button', { name: 'Revisar publicação no Instagram' }))
  const dialog = screen.getByRole('dialog')
  return {
    user,
    dialog,
    photos: within(dialog).getAllByRole('img'),
    confirm: within(dialog).getByRole('button', { name: 'Confirmar publicação' }),
  }
}
