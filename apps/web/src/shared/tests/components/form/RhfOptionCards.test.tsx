import { zodResolver } from '@hookform/resolvers/zod'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { RhfOptionCards } from '@shared/components/form'

const schema = z.object({ reason: z.string({ invalid_type_error: 'Escolha um motivo' }) })

function ReasonForm({
  onSubmit,
  onValueChange,
}: {
  onSubmit: (values: z.infer<typeof schema>) => void
  onValueChange?: (value: string) => void
}) {
  const { control, handleSubmit } = useForm<{ reason: string | null }>({
    defaultValues: { reason: null },
    resolver: zodResolver(schema),
  })

  return (
    <form onSubmit={handleSubmit((values) => onSubmit(schema.parse(values)))}>
      <RhfOptionCards
        control={control}
        name="reason"
        label="Motivo"
        required
        onValueChange={onValueChange}
        options={[
          { value: 'FAKE', label: 'Parece falsa', hint: 'a pessoa não foi cliente' },
          { value: 'OFFENSIVE', label: 'Ofensa' },
        ]}
      />
      <button type="submit">Enviar</button>
    </form>
  )
}

describe('RhfOptionCards', () => {
  it('shows the options as one labelled radio group with their hints', () => {
    render(<ReasonForm onSubmit={vi.fn()} />)

    expect(screen.getByRole('radiogroup', { name: 'Motivo' })).toBeVisible()
    expect(screen.getByRole('radio', { name: /Parece falsa/ })).not.toBeChecked()
    expect(screen.getByText('a pessoa não foi cliente')).toBeVisible()
  })

  it('shows the schema error and sends the chosen option', async () => {
    const onSubmit = vi.fn()
    const onValueChange = vi.fn()
    render(<ReasonForm onSubmit={onSubmit} onValueChange={onValueChange} />)

    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByText('Escolha um motivo')).toBeVisible()
    expect(onSubmit).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('radio', { name: /Ofensa/ }))
    expect(onValueChange).toHaveBeenCalledWith('OFFENSIVE')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(onSubmit).toHaveBeenCalledWith({ reason: 'OFFENSIVE' })
    expect(screen.queryByText('Escolha um motivo')).not.toBeInTheDocument()
  })
})
