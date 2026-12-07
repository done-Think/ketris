// @vitest-environment node
import { createRef } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { ProfileModal } from '../../../components/layout/ProfileModal'

vi.mock('next/navigation', async () => ({
  ...(await vi.importActual<typeof import('next/navigation')>('next/navigation')),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}))

describe('ProfileModal on the server', () => {
  it('renders closed without a document, as a signed-in page does during SSR', () => {
    expect(typeof document).toBe('undefined')

    expect(() =>
      renderToString(
        <ProfileModal
          open={false}
          anchorRef={createRef<HTMLButtonElement>()}
          userProfile={{ name: 'Ana Silva', email: 'ana@ketris.dev', role: 'RENTER' }}
          actions={[]}
          onClose={vi.fn()}
        />,
      ),
    ).not.toThrow()
  })
})
