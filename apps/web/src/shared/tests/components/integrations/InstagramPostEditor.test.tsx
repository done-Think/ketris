import { useState } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InstagramPostEditor } from '@shared/components/integrations/InstagramPostEditor'

class TestPointerEvent extends MouseEvent {
  readonly pointerId: number
  readonly pointerType: string

  constructor(type: string, options: PointerEventInit = {}) {
    super(type, options)
    this.pointerId = options.pointerId ?? 1
    this.pointerType = options.pointerType ?? 'mouse'
  }
}

const originalElementFromPoint = Object.getOwnPropertyDescriptor(document, 'elementFromPoint')

function Editor({ disabled = false }: { disabled?: boolean }) {
  const [selected, setSelected] = useState([
    'https://example.com/first.jpg',
    'https://example.com/second.jpg',
  ])
  const [caption, setCaption] = useState('Reviewed caption')
  return (
    <InstagramPostEditor
      disabled={disabled}
      images={[
        'https://example.com/first.jpg',
        'https://example.com/second.jpg',
        'https://example.com/third.jpg',
      ]}
      selected={selected}
      caption={caption}
      onSelectionChange={setSelected}
      onCaptionChange={setCaption}
    />
  )
}

describe('Instagram publication review', () => {
  it('shows the preparation notice after the photos and before the caption without pixel dimensions', () => {
    render(<Editor />)
    const notice = screen.getByText(/recorte central/)
    const photos = screen.getAllByRole('img')
    const caption = screen.getByRole('textbox', { name: 'Legenda' })
    expect(photos.at(-1)?.compareDocumentPosition(notice)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(notice.compareDocumentPosition(caption)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(notice).not.toHaveTextContent('1080')
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    if (originalElementFromPoint) {
      Object.defineProperty(document, 'elementFromPoint', originalElementFromPoint)
    } else {
      Reflect.deleteProperty(document, 'elementFromPoint')
    }
  })
  it('previews the centered square crop and explains that the original files are preserved', () => {
    render(<Editor />)
    for (const photo of screen.getAllByRole('img')) {
      expect(photo).toHaveStyle({ objectFit: 'cover', objectPosition: 'center', aspectRatio: '1' })
    }
    expect(screen.getByText(/com recorte central e sem margens adicionadas/)).toBeInTheDocument()
    expect(screen.getByText(/Os arquivos originais serão preservados/)).toBeInTheDocument()
  })
  it('keeps the full editable caption and allows photo selection before confirming', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    await user.clear(screen.getByRole('textbox', { name: 'Legenda' }))
    await user.type(screen.getByRole('textbox', { name: 'Legenda' }), 'Final caption')
    await user.click(screen.getByRole('checkbox', { name: 'Selecionar' }))
    expect(screen.getByRole('textbox', { name: 'Legenda' })).toHaveValue('Final caption')
    expect(
      screen.getAllByRole('checkbox').filter((input) => (input as HTMLInputElement).checked),
    ).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Confirmar publicação' })).not.toBeInTheDocument()
  })
  it('reorders the selected photos without dropping their selection', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    const actions = screen.getByRole('group', { name: 'Opções da foto 1' })
    expect(within(actions).getByRole('button', { name: 'Para frente' })).toBeDisabled()
    await user.click(within(actions).getByRole('button', { name: 'Para trás' }))
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/second.jpg')
    expect(screen.getByRole('checkbox', { name: 'Foto 1' })).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Foto movida da posição 1 para a posição 2.',
    )
    expect(within(actions).getByRole('button', { name: 'Para trás' })).toBeDisabled()
    await user.click(within(actions).getByRole('button', { name: 'Para frente' }))
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/first.jpg')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Foto movida da posição 2 para a posição 1.',
    )
  })

  it('allows keyboard reordering through the photo arrows', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    expect(screen.queryByRole('button', { name: /Arrastar foto/ })).not.toBeInTheDocument()
    const actions = screen.getByRole('group', { name: 'Opções da foto 1' })
    actions.focus()
    await user.tab()
    expect(within(actions).getByRole('button', { name: 'Para trás' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/second.jpg')
    within(actions).getByRole('button', { name: 'Para frente' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/first.jpg')
  })

  it('shows the arrow tooltip on hover', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    const actions = screen.getByRole('group', { name: 'Opções da foto 1' })
    await user.hover(within(actions).getByRole('button', { name: 'Para trás' }))
    expect(await screen.findByRole('tooltip', { name: 'Para trás' })).toBeVisible()
  })

  it('shows the arrow tooltip on keyboard focus', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    const actions = screen.getByRole('group', { name: 'Opções da foto 1' })
    actions.focus()
    await user.tab()
    expect(await screen.findByRole('tooltip', { name: 'Para trás' })).toBeVisible()
  })

  it.each(['cancel', 'escape', 'unselected', 'outside', 'lostCapture'])(
    'keeps the order after an invalid or cancelled drag: %s',
    (reason) => {
      vi.stubGlobal('PointerEvent', TestPointerEvent)
      render(<Editor />)
      const handle = screen.getAllByRole('img')[0]
      Object.defineProperty(handle, 'setPointerCapture', { configurable: true, value: vi.fn() })
      const target = screen.getAllByRole('img')[reason === 'unselected' ? 2 : 1]
      Object.defineProperty(document, 'elementFromPoint', {
        configurable: true,
        value: vi.fn(() => (reason === 'outside' ? null : target)),
      })
      fireEvent.pointerDown(handle, { button: 0, clientX: 10, clientY: 10 })
      fireEvent.pointerMove(handle, { clientX: 120, clientY: 10 })
      if (reason === 'cancel') fireEvent.pointerCancel(handle)
      if (reason === 'escape')
        fireEvent.keyDown(screen.getByRole('group', { name: 'Opções da foto 1' }), {
          key: 'Escape',
        })
      if (reason === 'lostCapture') fireEvent.lostPointerCapture(handle)
      fireEvent.pointerUp(handle, { clientX: 120, clientY: 10 })
      expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/first.jpg')
    },
  )

  it('blocks selection, reordering and caption changes while disabled', () => {
    render(<Editor disabled />)
    for (const control of screen.getAllByRole('button')) expect(control).toBeDisabled()
    for (const control of screen.getAllByRole('checkbox')) expect(control).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Legenda' })).toBeDisabled()
  })

  it.each(['mouse', 'touch'])('reorders by dragging the whole photo with %s', (pointerType) => {
    vi.useFakeTimers()
    vi.stubGlobal('PointerEvent', TestPointerEvent)
    render(<Editor />)
    const [photo, target] = screen.getAllByRole('img')
    Object.defineProperty(photo, 'setPointerCapture', { configurable: true, value: vi.fn() })
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => target })
    fireEvent.pointerDown(photo, { button: 0, clientX: 10, clientY: 10, pointerType })
    if (pointerType === 'touch') act(() => vi.advanceTimersByTime(300))
    fireEvent.pointerMove(photo, { clientX: 120, clientY: 10, pointerType })
    fireEvent.pointerUp(photo, { clientX: 120, clientY: 10, pointerType })
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/second.jpg')
    expect(screen.getByRole('checkbox', { name: 'Foto 1' })).toBeChecked()
    expect(screen.getByRole('group', { name: 'Opções da foto 2' })).toHaveFocus()
  })

  it('allows touch scrolling before a long press and cancels the pending drag', () => {
    vi.useFakeTimers()
    vi.stubGlobal('PointerEvent', TestPointerEvent)
    render(<Editor />)
    const photo = screen.getAllByRole('img')[0]
    Object.defineProperty(photo, 'setPointerCapture', { configurable: true, value: vi.fn() })
    const scroll = new Event('touchmove', { bubbles: true, cancelable: true })
    fireEvent.pointerDown(photo, { button: 0, clientX: 10, clientY: 10, pointerType: 'touch' })
    fireEvent(photo, scroll)
    expect(scroll.defaultPrevented).toBe(false)
    fireEvent.pointerMove(photo, { clientX: 10, clientY: 40, pointerType: 'touch' })
    act(() => vi.advanceTimersByTime(300))
    fireEvent.pointerUp(photo, { clientX: 120, clientY: 10, pointerType: 'touch' })
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/first.jpg')
  })

  it('prevents touch scrolling only while a held photo is being dragged', () => {
    vi.useFakeTimers()
    vi.stubGlobal('PointerEvent', TestPointerEvent)
    render(<Editor />)
    const photo = screen.getAllByRole('img')[0]
    Object.defineProperty(photo, 'setPointerCapture', { configurable: true, value: vi.fn() })
    fireEvent.pointerDown(photo, { button: 0, pointerType: 'touch' })
    act(() => vi.advanceTimersByTime(300))
    const dragMove = new Event('touchmove', { bubbles: true, cancelable: true })
    fireEvent(photo, dragMove)
    expect(dragMove.defaultPrevented).toBe(true)
    fireEvent.pointerCancel(photo)
    const scroll = new Event('touchmove', { bubbles: true, cancelable: true })
    fireEvent(photo, scroll)
    expect(scroll.defaultPrevented).toBe(false)
  })

  it('cancels a photo drag using Escape on the focused photo controls', () => {
    vi.stubGlobal('PointerEvent', TestPointerEvent)
    render(<Editor />)
    const [photo, target] = screen.getAllByRole('img')
    Object.defineProperty(photo, 'setPointerCapture', { configurable: true, value: vi.fn() })
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => target })
    fireEvent.pointerDown(photo, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(photo, { clientX: 120, clientY: 10 })
    const handle = screen.getByRole('group', { name: 'Opções da foto 1' })
    expect(handle).toHaveFocus()
    fireEvent.keyDown(handle, { key: 'Escape' })
    fireEvent.pointerUp(photo, { clientX: 120, clientY: 10 })
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/first.jpg')
  })

  it.each([false, true])(
    'does not drag an unselected or disabled photo (disabled: %s)',
    (disabled) => {
      vi.stubGlobal('PointerEvent', TestPointerEvent)
      render(<Editor disabled={disabled} />)
      const photo = screen.getAllByRole('img')[disabled ? 0 : 2]
      const capture = vi.fn()
      Object.defineProperty(photo, 'setPointerCapture', { configurable: true, value: capture })
      fireEvent.pointerDown(photo, { button: 0, clientX: 10, clientY: 10 })
      fireEvent.pointerMove(photo, { clientX: 120, clientY: 10 })
      fireEvent.pointerUp(photo, { clientX: 120, clientY: 10 })
      expect(capture).not.toHaveBeenCalled()
      expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/first.jpg')
    },
  )
})
