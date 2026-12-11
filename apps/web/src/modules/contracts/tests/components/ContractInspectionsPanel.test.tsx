import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ContractInspectionsPanel } from '../../components/contract-detail/ContractInspectionsPanel'
import type { ContractInspectionsResponse, Inspection } from '../../types/inspection'

const state = vi.hoisted(() => ({
  data: null as unknown,
  create: vi.fn(),
  acknowledge: vi.fn(),
  complete: vi.fn(),
}))

vi.mock('../../hooks/use-contract-inspections', () => {
  const idle = { isPending: false, isError: false, error: null }
  return {
    useContractInspections: () => ({
      isPending: false,
      isError: false,
      data: state.data,
      refetch: vi.fn(),
    }),
    useCreateInspection: () => ({ ...idle, mutate: state.create }),
    useCompleteInspection: () => ({ ...idle, mutate: state.complete }),
    useAcknowledgeInspection: () => ({ ...idle, mutate: state.acknowledge }),
    useInspectionItemActions: () => ({
      add: { ...idle, mutateAsync: vi.fn() },
      update: { ...idle, mutate: vi.fn() },
      remove: { ...idle, mutate: vi.fn() },
      addPhoto: { ...idle, mutate: vi.fn() },
      removePhoto: { ...idle, mutate: vi.fn() },
    }),
  }
})

function inspection(overrides: Partial<Inspection> = {}): Inspection {
  return {
    id: 'i1',
    contractId: 'c1',
    kind: 'ENTRY',
    status: 'COMPLETED',
    notes: null,
    completedAt: '2031-01-02T12:00:00.000Z',
    reportDocumentId: 'doc1',
    createdAt: '2031-01-01T12:00:00.000Z',
    items: [
      {
        id: 'it1',
        room: 'Sala',
        name: 'Piso',
        condition: 'POOR',
        notes: 'Riscos',
        photos: [
          { id: 'p1', contentType: 'image/jpeg', sizeBytes: 10, url: 'https://files.test/p1' },
        ],
      },
    ],
    acknowledgements: [],
    pendingAcknowledgements: ['RENTER'],
    ...overrides,
  }
}

function show(partial: Partial<ContractInspectionsResponse>, status = 'ACTIVE') {
  state.data = {
    canManage: false,
    viewerParticipates: false,
    viewerCanAcknowledge: [],
    inspections: [],
    differences: null,
    ...partial,
  }
  render(<ContractInspectionsPanel contractId="c1" contractStatus={status} />)
}

beforeEach(() => vi.clearAllMocks())

describe('ContractInspectionsPanel', () => {
  it('lets a manager start the entry inspection on an active contract', () => {
    show({ canManage: true })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar vistoria de entrada' }))
    expect(state.create).toHaveBeenCalledWith({ kind: 'ENTRY' })
    expect(screen.getByRole('button', { name: 'Iniciar vistoria de saída' })).toBeInTheDocument()
  })

  it('does not offer the exit inspection before the contract is active', () => {
    show({ canManage: true }, 'SIGNED')
    expect(screen.queryByRole('button', { name: 'Iniciar vistoria de saída' })).toBeNull()
  })

  it('shows the completed items with photos and lets the renter agree', () => {
    show({ viewerParticipates: true, viewerCanAcknowledge: ['i1'], inspections: [inspection()] })
    expect(screen.getByText('Piso')).toBeInTheDocument()
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://files.test/p1')
    expect(screen.queryByRole('button', { name: /Adicionar foto/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Estou de acordo' }))
    expect(state.acknowledge).toHaveBeenCalledWith({ agreed: true })
  })

  it('requires a reason before sending a disagreement', () => {
    show({ viewerParticipates: true, viewerCanAcknowledge: ['i1'], inspections: [inspection()] })
    fireEvent.click(screen.getByRole('button', { name: 'Discordo' }))
    const send = screen.getByRole('button', { name: 'Enviar discordância' })
    expect(send).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Motivo da discordância'), {
      target: { value: 'Já estava assim' },
    })
    fireEvent.click(send)
    expect(state.acknowledge).toHaveBeenCalledWith({ agreed: false, comment: 'Já estava assim' })
  })

  it('shows the entry x exit differences', () => {
    show({
      inspections: [inspection(), inspection({ id: 'i2', kind: 'EXIT' })],
      differences: [
        {
          room: 'Sala',
          name: 'Piso',
          kind: 'WORSENED',
          entryCondition: 'GOOD',
          exitCondition: 'DAMAGED',
          entryNotes: null,
          exitNotes: null,
        },
      ],
    })
    expect(
      screen.getByText(/Sala · Piso: piorou \(entrada: Bom; saída: Danificado\)/),
    ).toBeInTheDocument()
  })

  it('lets a manager edit a draft with photos and complete it', () => {
    show({ canManage: true, inspections: [inspection({ status: 'DRAFT', completedAt: null })] })
    expect(screen.getByRole('button', { name: 'Adicionar foto' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Concluir vistoria e gerar laudo' }))
    expect(state.complete).toHaveBeenCalled()
  })
})
