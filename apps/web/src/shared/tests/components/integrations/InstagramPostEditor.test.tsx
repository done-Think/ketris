import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InstagramPostEditor } from '@shared/components/integrations/InstagramPostEditor'
import type { InstagramPhotoCrop } from '@shared/types/instagram-crop'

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

const photos = [
  'https://example.com/first.jpg',
  'https://example.com/second.jpg',
  'https://example.com/third.jpg',
]

function Editor({
  disabled = false,
  initialSelected = photos.slice(0, 2),
  onSelectionChange = () => {},
}: {
  disabled?: boolean
  initialSelected?: string[]
  onSelectionChange?: (urls: string[]) => void
}) {
  const [crops, setCrops] = useState<InstagramPhotoCrop[]>([])
  const [selected, setSelected] = useState(initialSelected)
  const [caption, setCaption] = useState('Reviewed caption')
  return (
    <>
      <pre data-testid="saved-crops">{JSON.stringify(crops)}</pre>
      <InstagramPostEditor
        crops={crops}
        onCropsChange={setCrops}
        disabled={disabled}
        images={photos}
        selected={selected}
        caption={caption}
        onSelectionChange={(urls) => {
          onSelectionChange(urls)
          setSelected(urls)
        }}
        onCaptionChange={setCaption}
      />
    </>
  )
}

describe('Instagram publication review', () => {
  it('shows the preparation notice after the photos and before the caption without pixel dimensions', () => {
    render(<Editor />)
    const notice = screen.getByText(/com o recorte escolhido e sem margens adicionadas/)
    const photos = screen.getAllByRole('img')
    const caption = screen.getByRole('textbox', { name: 'Legenda' })
    expect(photos.at(-1)?.compareDocumentPosition(notice)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(notice.compareDocumentPosition(caption)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(notice).not.toHaveTextContent('1080')
  })
  it('describes the list once and gives each photo a short position label', () => {
    render(<Editor initialSelected={photos} />)
    const list = screen.getByRole('list', { name: 'Fotos da publicação' })
    const instruction = list.getAttribute('aria-describedby')!
    expect(document.getElementById(instruction)).toHaveTextContent('Arraste a foto para ordenar')
    expect(document.querySelectorAll(`[aria-describedby="${instruction}"]`)).toHaveLength(1)
    for (let order = 1; order <= 3; order++) {
      expect(screen.getByRole('group', { name: `Foto ${order} de 3` })).not.toHaveAttribute(
        'aria-describedby',
      )
    }
  })

  it.each(['earlier', 'later'] as const)(
    'moves the middle photo with the keyboard toward %s and keeps focus on an enabled arrow',
    async (direction) => {
      const onSelectionChange = vi.fn()
      const user = userEvent.setup()
      render(<Editor initialSelected={photos} onSelectionChange={onSelectionChange} />)
      const actions = screen.getByRole('group', { name: 'Foto 2 de 3' })
      const earlier = within(actions).getByRole('button', { name: 'Mover em direção ao início' })
      const later = within(actions).getByRole('button', { name: 'Mover em direção ao fim' })
      const moving = direction === 'earlier' ? earlier : later
      act(() => moving.focus())
      await user.keyboard('{Enter}')
      const expected =
        direction === 'earlier'
          ? [photos[1], photos[0], photos[2]]
          : [photos[0], photos[2], photos[1]]
      expect(onSelectionChange).toHaveBeenCalledOnce()
      expect(onSelectionChange).toHaveBeenCalledWith(expected)
      expect(screen.getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual(expected)
      expect(moving).toBeDisabled()
      expect(direction === 'earlier' ? later : earlier).toHaveFocus()
      const cover = screen.getByText('Capa').closest('[data-photo-url]')
      expect(cover).toHaveAttribute('data-photo-url', expected[0])
      await user.keyboard(' ')
      expect(onSelectionChange).toHaveBeenLastCalledWith(photos)
      expect(direction === 'earlier' ? later : earlier).toHaveFocus()
    },
  )

  it.each(['mouse', 'touch'])(
    'sends the full order when dragging the middle of three photos with %s',
    (pointerType) => {
      vi.useFakeTimers()
      vi.stubGlobal('PointerEvent', TestPointerEvent)
      const onSelectionChange = vi.fn()
      render(<Editor initialSelected={photos} onSelectionChange={onSelectionChange} />)
      const [target, photo] = screen.getAllByRole('img')
      Object.defineProperty(photo, 'setPointerCapture', { configurable: true, value: vi.fn() })
      Object.defineProperty(document, 'elementFromPoint', {
        configurable: true,
        value: () => target,
      })
      fireEvent.pointerDown(photo, { button: 0, clientX: 10, clientY: 10, pointerType })
      if (pointerType === 'touch') act(() => vi.advanceTimersByTime(300))
      fireEvent.pointerMove(photo, { clientX: 120, clientY: 10, pointerType })
      fireEvent.pointerUp(photo, { clientX: 120, clientY: 10, pointerType })
      expect(onSelectionChange).toHaveBeenCalledOnce()
      expect(onSelectionChange).toHaveBeenCalledWith([photos[1], photos[0], photos[2]])
      expect(screen.getByRole('group', { name: 'Foto 1 de 3' })).toHaveFocus()
      expect(screen.getByText('Capa').closest('[data-photo-url]')).toHaveAttribute(
        'data-photo-url',
        photos[1],
      )
    },
  )

  it('clears and repeats identical announcements from consecutive moves of different photos', () => {
    vi.useFakeTimers()
    render(<Editor initialSelected={photos} />)
    const status = screen.getByRole('status')
    const moveMiddle = () =>
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Foto 2 de 3' })).getByRole('button', {
          name: 'Mover em direção ao início',
        }),
      )
    moveMiddle()
    expect(status).toBeEmptyDOMElement()
    act(() => vi.advanceTimersByTime(100))
    expect(status).toHaveTextContent('Foto movida da posição 2 para a posição 1.')
    moveMiddle()
    expect(status).toBeEmptyDOMElement()
    act(() => vi.advanceTimersByTime(100))
    expect(status).toHaveTextContent('Foto movida da posição 2 para a posição 1.')
  })

  it('provides a 40px touch target while keeping the arrow icon compact', () => {
    render(<Editor />)
    const button = within(screen.getByRole('group', { name: 'Foto 1 de 2' })).getByRole('button', {
      name: 'Mover em direção ao fim',
    })
    expect(button).toHaveStyle({ width: '40px', height: '40px' })
    expect(button.querySelector('svg')).toHaveStyle({ fontSize: '16px' })
  })

  function loadPhoto(photo: HTMLElement, width = 1200, height = 900) {
    Object.defineProperties(photo, {
      naturalWidth: { configurable: true, value: width },
      naturalHeight: { configurable: true, value: height },
    })
    fireEvent.load(photo)
  }

  async function editFirst() {
    const user = userEvent.setup()
    await user.click(screen.getAllByRole('button', { name: 'Editar enquadramento' })[0])
    const editor = screen.getByRole('group', { name: 'Editar enquadramento' })
    const image = within(editor).getByRole('img')
    loadPhoto(image, 1200, 900)
    return { user, editor, image }
  }

  it('edits inline without a dialog or sliders and keeps the crop after reordering', async () => {
    render(<Editor />)
    const { user, editor } = await editFirst()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    const corner = within(editor).getByRole('button', {
      name: 'Redimensionar pelo canto inferior direito',
    })
    fireEvent.keyDown(corner, { key: 'ArrowLeft', shiftKey: true })
    const area = within(editor).getByRole('button', { name: 'Área de recorte' })
    fireEvent.keyDown(area, { key: 'ArrowRight' })
    const overlayStyle = {
      left: getComputedStyle(area.parentElement!).left,
      top: getComputedStyle(area.parentElement!).top,
      width: getComputedStyle(area.parentElement!).width,
      height: getComputedStyle(area.parentElement!).height,
    }
    const actions = screen.getByRole('group', { name: 'Foto 1 de 2' })
    expect(
      within(actions).getByRole('button', { name: 'Mover em direção ao início' }),
    ).toBeDisabled()
    await user.click(within(editor).getByRole('button', { name: 'Aplicar enquadramento' }))
    const preview = screen.getAllByRole('img')[0]
    loadPhoto(preview)
    expect(preview).not.toHaveStyle({ width: '177.77777777777777%' })
    await user.click(screen.getAllByRole('button', { name: 'Mover em direção ao fim' })[0])
    expect(screen.getAllByRole('img')[1]).toBe(preview)
    await user.click(screen.getAllByRole('button', { name: 'Editar enquadramento' })[1])
    const reopened = screen.getByRole('group', { name: 'Editar enquadramento' })
    loadPhoto(within(reopened).getByRole('img'))
    expect(
      within(reopened).getByRole('button', { name: 'Área de recorte' }).parentElement,
    ).toHaveStyle(overlayStyle)
  })

  it.each(['cancel', 'escape'])('discards a draft using %s', async (method) => {
    render(<Editor />)
    const { user, editor } = await editFirst()
    fireEvent.keyDown(
      within(editor).getByRole('button', { name: 'Redimensionar pelo canto inferior direito' }),
      { key: 'ArrowLeft', shiftKey: true },
    )
    if (method === 'cancel')
      await user.click(within(editor).getByRole('button', { name: 'Cancelar' }))
    else fireEvent.keyDown(editor, { key: 'Escape' })
    const reopened = await editFirst()
    expect(
      within(reopened.editor).getByRole('button', { name: 'Área de recorte' }).parentElement,
    ).toHaveStyle({ width: '100%', left: '0%' })
  })

  it('restores the centered crop and leaves other photos unchanged', async () => {
    render(<Editor />)
    const { user, editor } = await editFirst()
    fireEvent.keyDown(
      within(editor).getByRole('button', { name: 'Redimensionar pelo canto inferior direito' }),
      { key: 'ArrowLeft', shiftKey: true },
    )
    await user.click(within(editor).getByRole('button', { name: 'Restaurar enquadramento' }))
    expect(
      within(editor).getByRole('button', { name: 'Área de recorte' }).parentElement,
    ).toHaveStyle({ width: '100%', left: '0%' })
    await user.click(within(editor).getByRole('button', { name: 'Aplicar enquadramento' }))
    await user.click(screen.getAllByRole('button', { name: 'Editar enquadramento' })[1])
    const other = screen.getByRole('group', { name: 'Editar enquadramento' })
    loadPhoto(within(other).getByRole('img'))
    expect(
      within(other).getByRole('button', { name: 'Área de recorte' }).parentElement,
    ).toHaveStyle({ width: '100%', left: '0%' })
  })

  it.each(['mouse', 'touch'])(
    'moves and resizes inline with %s without reordering',
    async (pointerType) => {
      vi.stubGlobal('PointerEvent', TestPointerEvent)
      render(<Editor />)
      const { editor, image } = await editFirst()
      const frame = image.parentElement!
      vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 320, 180))
      const area = within(editor).getByRole('button', { name: 'Área de recorte' })
      const corner = within(editor).getByRole('button', {
        name: 'Redimensionar pelo canto inferior direito',
      })
      for (const target of [area, corner])
        Object.defineProperty(target, 'setPointerCapture', { configurable: true, value: vi.fn() })
      fireEvent.pointerDown(area, { button: 0, pointerType, clientX: 100, clientY: 100 })
      fireEvent.pointerMove(area, { pointerType, clientX: 1000, clientY: 100 })
      fireEvent.pointerUp(area, { pointerType, clientX: 1000, clientY: 100 })
      expect(area.parentElement).toHaveStyle({ left: '0%', width: '100%' })
      fireEvent.pointerDown(corner, { button: 0, pointerType, clientX: 200, clientY: 180 })
      fireEvent.pointerUp(corner, { pointerType, clientX: 140, clientY: 120 })
      expect(area.parentElement).toHaveStyle({
        width: '79%',
        height: '79%',
        left: '0%',
      })
      expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/first.jpg')
      expect(image).toHaveStyle({ width: '100%', height: 'auto' })
      const before = {
        left: getComputedStyle(area.parentElement!).left,
        top: getComputedStyle(area.parentElement!).top,
        width: getComputedStyle(area.parentElement!).width,
      }
      fireEvent.pointerDown(area, { button: 0, pointerType, clientX: 100, clientY: 100 })
      fireEvent.pointerMove(area, { pointerType, clientX: -1000, clientY: 100 })
      fireEvent.pointerCancel(area, { pointerType })
      expect(area.parentElement).toHaveStyle(before)
    },
  )

  it.each([
    [1600, 900, '0.0625%', '0%', '99.9375%', '100%'],
    [1200, 900, '0%', '0%', '100%', '100%'],
    [900, 1200, '0%', '3.166666666666667%', '100%', '93.75%'],
    [900, 900, '0%', '0%', '100%', '100%'],
  ])(
    'shows the complete %sx%s photo with the first photo aspect ratio',
    async (width, height, left, top, cropWidth, cropHeight) => {
      render(<Editor />)
      const { editor, image } = await editFirst()
      loadPhoto(image, Number(width), Number(height))
      expect(
        within(editor).getByRole('button', { name: 'Área de recorte' }).parentElement,
      ).toHaveStyle({
        left,
        top,
        width: cropWidth,
        height: cropHeight,
        boxShadow: '0 0 0 9999px rgba(0,0,0,0.6)',
      })
    },
  )

  it('blocks saving when the image cannot load', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    await user.click(screen.getAllByRole('button', { name: 'Editar enquadramento' })[0])
    const editor = screen.getByRole('group', { name: 'Editar enquadramento' })
    expect(within(editor).getByRole('button', { name: 'Aplicar enquadramento' })).toBeDisabled()
    fireEvent.error(within(editor).getByRole('img'))
    expect(within(editor).getByRole('alert')).toHaveTextContent('Não foi possível carregar a foto')
    expect(within(editor).getByRole('button', { name: 'Aplicar enquadramento' })).toBeDisabled()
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
  it('reframes and saves the entire carousel when the first selected photo changes', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    const [landscape, portrait, square] = screen.getAllByRole('img')
    loadPhoto(landscape, 1200, 900)
    loadPhoto(portrait, 900, 1200)
    loadPhoto(square, 900, 900)
    expect(landscape.parentElement).toHaveStyle({ aspectRatio: String(4 / 3) })
    expect(portrait.parentElement).toHaveStyle({ aspectRatio: String(4 / 3) })
    expect(landscape).toHaveStyle({ width: '100%', height: '100%' })
    let saved = JSON.parse(screen.getByTestId('saved-crops').textContent!) as InstagramPhotoCrop[]
    expect(saved).toHaveLength(2)
    expect(saved.every((crop) => crop.aspectRatio === 4 / 3)).toBe(true)
    await user.click(screen.getAllByRole('button', { name: 'Mover em direção ao fim' })[0])
    expect(portrait.parentElement).toHaveStyle({ aspectRatio: '0.8' })
    expect(landscape.parentElement).toHaveStyle({ aspectRatio: '0.8' })
    saved = JSON.parse(screen.getByTestId('saved-crops').textContent!) as InstagramPhotoCrop[]
    expect(saved.every((crop) => crop.aspectRatio === 0.8)).toBe(true)
    await user.click(screen.getByRole('checkbox', { name: 'Selecionar' }))
    await user.click(screen.getByRole('checkbox', { name: 'Foto 1' }))
    expect(landscape.parentElement).toHaveStyle({ aspectRatio: String(4 / 3) })
    await user.click(screen.getByRole('checkbox', { name: 'Foto 1' }))
    expect(square.parentElement).toHaveStyle({ aspectRatio: '1' })
  })
  it('previews the centered square crop and explains that the original files are preserved', () => {
    render(<Editor />)
    for (const photo of screen.getAllByRole('img')) {
      expect(photo).toHaveStyle({ objectFit: 'cover', objectPosition: 'center', aspectRatio: '1' })
    }
    expect(
      screen.getByText(/com o recorte escolhido e sem margens adicionadas/),
    ).toBeInTheDocument()
    expect(screen.getByText(/Os arquivos originais serão preservados/)).toBeInTheDocument()
    const notice = screen.getByText(/com o recorte escolhido e sem margens adicionadas/)
    const photos = screen.getAllByRole('img')
    const caption = screen.getByRole('textbox', { name: 'Legenda' })
    expect(photos.at(-1)?.compareDocumentPosition(notice)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(notice.compareDocumentPosition(caption)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(notice).not.toHaveTextContent('1080')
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
    const actions = screen.getByRole('group', { name: 'Foto 1 de 2' })
    expect(
      within(actions).getByRole('button', { name: 'Mover em direção ao início' }),
    ).toBeDisabled()
    await user.click(within(actions).getByRole('button', { name: 'Mover em direção ao fim' }))
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/second.jpg')
    expect(screen.getByRole('checkbox', { name: 'Foto 1' })).toBeChecked()
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Foto movida da posição 1 para a posição 2.',
      ),
    )
    expect(within(actions).getByRole('button', { name: 'Mover em direção ao fim' })).toBeDisabled()
    await user.click(within(actions).getByRole('button', { name: 'Mover em direção ao início' }))
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/first.jpg')
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Foto movida da posição 2 para a posição 1.',
      ),
    )
  })

  it('allows keyboard reordering through the photo arrows', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    expect(screen.queryByRole('button', { name: /Arrastar foto/ })).not.toBeInTheDocument()
    const actions = screen.getByRole('group', { name: 'Foto 1 de 2' })
    actions.focus()
    await user.tab()
    expect(within(actions).getByRole('button', { name: 'Mover em direção ao fim' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/second.jpg')
    within(actions).getByRole('button', { name: 'Mover em direção ao início' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', 'https://example.com/first.jpg')
  })

  it('shows the arrow tooltip on hover', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    const actions = screen.getByRole('group', { name: 'Foto 1 de 2' })
    await user.hover(within(actions).getByRole('button', { name: 'Mover em direção ao fim' }))
    expect(await screen.findByRole('tooltip', { name: 'Mover em direção ao fim' })).toBeVisible()
  })

  it('shows the arrow tooltip on keyboard focus', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    const actions = screen.getByRole('group', { name: 'Foto 1 de 2' })
    actions.focus()
    await user.tab()
    expect(await screen.findByRole('tooltip', { name: 'Mover em direção ao fim' })).toBeVisible()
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
        fireEvent.keyDown(screen.getByRole('group', { name: 'Foto 1 de 2' }), {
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
    expect(screen.getByRole('group', { name: 'Foto 2 de 2' })).toHaveFocus()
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
    const handle = screen.getByRole('group', { name: 'Foto 1 de 2' })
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
