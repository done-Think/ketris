import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  ReviewContentFlagsAlert,
  ReviewPendingModerationAlert,
  ReviewRulesNote,
} from '@shared/components/reviews'

describe('ReviewContentFlagsAlert', () => {
  it('stays hidden while the text is clean', () => {
    const { container } = render(
      <ReviewContentFlagsAlert text="Atendimento excelente." subject="comment" />,
    )

    expect(container).toBeEmptyDOMElement()
  })

  it('lists every flag found in the comment while the person types', () => {
    render(
      <ReviewContentFlagsAlert
        text="Ligue 11 98765-4321 ou veja https://exemplo.com"
        subject="comment"
      />,
    )

    const alert = screen.getByRole('status')
    expect(alert).toHaveTextContent('Seu comentário tem um telefone e um link.')
    expect(alert).toHaveTextContent(
      'Tire o telefone e o link para publicar na hora. Se enviar assim, ele só aparece depois da revisão da Ketris.',
    )
  })

  it('speaks about the reply when the subject answers a review', () => {
    render(<ReviewContentFlagsAlert text="Mande para contato@exemplo.com" subject="reply" />)

    expect(screen.getByRole('status')).toHaveTextContent('Sua resposta tem um e-mail.')
  })
})

describe('review rules notes', () => {
  it('links the rules section of the privacy policy in a new tab', () => {
    render(<ReviewRulesNote />)

    const link = screen.getByRole('link', { name: 'regras das avaliações' })
    expect(link).toHaveAttribute('href', '/privacy')
    expect(link).toHaveAttribute('target', '_blank')
    expect(screen.getByText(/Sem telefone, e-mail, CPF, links ou ofensas/)).toBeVisible()
  })

  it('explains that the review waits for the Ketris team', () => {
    render(<ReviewPendingModerationAlert />)

    expect(screen.getByText(/está em análise pela equipe da Ketris/)).toBeVisible()
  })

  it('explains a hidden comment and a review locked by the moderation', () => {
    const { rerender } = render(<ReviewPendingModerationAlert notice="commentHidden" />)
    expect(screen.getByText(/ocultou o seu comentário/)).toBeVisible()

    rerender(<ReviewPendingModerationAlert notice="locked" />)
    expect(screen.getByText(/não pode ser editada agora/)).toBeVisible()
  })
})
