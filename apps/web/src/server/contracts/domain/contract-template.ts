import { formatCurrency } from '@shared/lib/utils/format'
import { digitsOnly } from '@shared/lib/utils/digits'
import { effectiveLateFeeRates } from '@shared/contracts/financial/late-fee-rates'
import type { LateFeeRateValues } from '@shared/contracts/financial/late-fee-rates.types'
import type { Contract } from './contract.entity'
import type { ContractType } from '../types/contract'
import { ContractTemplateIncompleteError } from './errors'

export interface ContractTemplateSection {
  heading: string
  paragraphs: string[]
}

export interface ContractTemplateDocument {
  title: string
  code: string
  intro: string[]
  sections: ContractTemplateSection[]
  signatures: { role: 'landlord' | 'renter' | 'guarantor'; name: string; document: string }[]
}

const typeTitles: Record<ContractType, string> = {
  RESIDENTIAL: 'CONTRATO DE LOCAÇÃO RESIDENCIAL',
  COMMERCIAL: 'CONTRATO DE LOCAÇÃO COMERCIAL',
  SEASONAL: 'CONTRATO DE LOCAÇÃO POR TEMPORADA',
}

const purposeByType: Record<ContractType, string> = {
  RESIDENTIAL: 'exclusivamente para fins de moradia do Locatário e de sua família',
  COMMERCIAL: 'exclusivamente para o exercício de atividade comercial do Locatário',
  SEASONAL: 'para temporada, sem finalidade de moradia permanente, pelo prazo determinado',
}

const indexNames = {
  IPCA: 'IPCA (Índice Nacional de Preços ao Consumidor Amplo)',
  IGPM: 'IGP-M (Índice Geral de Preços do Mercado)',
  INPC: 'INPC (Índice Nacional de Preços ao Consumidor)',
} as const

const guaranteeNames = {
  GUARANTOR: 'fiador',
  DEPOSIT: 'caução em dinheiro',
  SURETY_BOND: 'seguro-fiança',
  CAPITALIZATION_BOND: 'título de capitalização',
} as const

const date = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const percentage = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

function latePaymentParagraphs(
  contract: Pick<Contract, 'lateFeeRate' | 'monthlyInterestRate'>,
  accountRates: LateFeeRateValues | null,
) {
  const { lateFeeRate: fee, monthlyInterestRate: interest } = effectiveLateFeeRates(
    contract,
    accountRates,
  )
  if (fee === 0 && interest === 0) return []
  return [
    `Em caso de atraso, incidem multa de ${percentage.format(fee)}% sobre o valor devido e juros de ${percentage.format(interest)}% ao mês, proporcionais aos dias de atraso.`,
  ]
}

function formatCpf(value: string) {
  const digits = digitsOnly(value)
  return digits.length === 11
    ? `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`
    : value
}

function months(contract: Pick<Contract, 'startDate' | 'endDate'>) {
  const { startDate: start, endDate: end } = contract
  const total =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth()
  return Math.max(total + (end.getUTCDate() >= start.getUTCDate() ? 0 : -1), 0)
}

function missingFields(contract: Contract): string[] {
  const missing: string[] = []
  const need = (label: string, value: unknown) => {
    if (value === null || value === undefined || String(value).trim() === '') missing.push(label)
  }
  need('imóvel', contract.property.title)
  need('endereço do imóvel', contract.property.address)
  need('valor do aluguel', contract.amount > 0 ? contract.amount : null)
  need('dia de vencimento', contract.dueDay)
  need('data de início', contract.startDate)
  need('data de término', contract.endDate)
  need('índice de reajuste', contract.adjustmentIndex)
  need('tipo de garantia', contract.guaranteeType)
  const roles = [
    ['LANDLORD', 'locador'],
    ['RENTER', 'locatário'],
    ...(contract.guaranteeType === 'GUARANTOR' ? [['GUARANTOR', 'fiador']] : []),
  ] as const
  for (const [role, label] of roles) {
    const party = contract.parties.find((candidate) => candidate.role === role)
    if (!party) {
      missing.push(label)
      continue
    }
    need(`nome do ${label}`, party.name)
    need(`CPF do ${label}`, party.cpf)
    need(`e-mail do ${label}`, party.email)
  }
  return missing
}

/**
 * Standard lease text filled only with the registered contract data. It refuses to render when any
 * field would be blank, so a generated contract never carries an empty placeholder.
 */
export function buildContractTemplate(
  contract: Contract,
  accountRates: LateFeeRateValues | null = null,
): ContractTemplateDocument {
  const missing = missingFields(contract)
  if (missing.length > 0) throw new ContractTemplateIncompleteError(missing)

  const landlord = contract.parties.find((party) => party.role === 'LANDLORD')!
  const renter = contract.parties.find((party) => party.role === 'RENTER')!
  const guarantor = contract.parties.find((party) => party.role === 'GUARANTOR')
  const describe = (party: typeof landlord, role: string) =>
    `${party.name}, inscrito(a) no CPF sob o nº ${formatCpf(party.cpf)}, e-mail ${party.email}, doravante denominado(a) ${role}`
  const term = months(contract)

  const sections: ContractTemplateSection[] = [
    {
      heading: 'Cláusula 1ª - Do objeto',
      paragraphs: [
        `O Locador cede ao Locatário, em locação, o imóvel "${contract.property.title}", situado em ${contract.property.address}, ${purposeByType[contract.type]}.`,
      ],
    },
    {
      heading: 'Cláusula 2ª - Do prazo',
      paragraphs: [
        `A locação tem prazo de ${term} ${term === 1 ? 'mês' : 'meses'}, com início em ${date.format(contract.startDate)} e término em ${date.format(contract.endDate)}, quando o imóvel deve ser devolvido, salvo prorrogação formal entre as partes.`,
      ],
    },
    {
      heading: 'Cláusula 3ª - Do aluguel',
      paragraphs: [
        `O aluguel mensal é de ${formatCurrency(contract.amount, 'pt-BR')}, devido até o dia ${contract.dueDay} de cada mês.`,
        `O valor será reajustado a cada doze meses pelo índice ${indexNames[contract.adjustmentIndex]}, ou outro que venha a substituí-lo, com o valor do reajuste acordado entre as partes.`,
        ...latePaymentParagraphs(contract, accountRates),
      ],
    },
    {
      heading: 'Cláusula 4ª - Da garantia',
      paragraphs: [
        guarantor
          ? `A locação é garantida por fiador: ${describe(guarantor, 'Fiador')}, que responde solidariamente por todas as obrigações do Locatário.`
          : `A locação é garantida por ${guaranteeNames[contract.guaranteeType]}, nos termos acordados entre as partes e da legislação aplicável.`,
      ],
    },
    {
      heading: 'Cláusula 5ª - Das obrigações',
      paragraphs: [
        'O Locatário obriga-se a pagar pontualmente o aluguel e os encargos, conservar o imóvel e devolvê-lo no estado em que o recebeu, salvo o desgaste natural pelo uso.',
        'O Locador obriga-se a entregar o imóvel em condições de uso e a garantir ao Locatário o uso pacífico durante a vigência do contrato.',
      ],
    },
    {
      heading: 'Cláusula 6ª - Da rescisão',
      paragraphs: [
        'O descumprimento de qualquer cláusula autoriza a parte prejudicada a rescindir o contrato, sem prejuízo das penalidades previstas em lei.',
      ],
    },
  ]
  if (contract.notes?.trim())
    sections.push({
      heading: 'Cláusula 7ª - Das condições adicionais',
      paragraphs: [contract.notes.trim()],
    })

  return {
    title: typeTitles[contract.type],
    code: contract.code,
    intro: [
      `Pelo presente instrumento particular, de um lado ${describe(landlord, 'Locador')}, e de outro ${describe(renter, 'Locatário')}, têm entre si justo e contratado o seguinte:`,
    ],
    sections,
    signatures: [
      { role: 'landlord', name: landlord.name, document: formatCpf(landlord.cpf) },
      { role: 'renter', name: renter.name, document: formatCpf(renter.cpf) },
      ...(guarantor
        ? [
            {
              role: 'guarantor' as const,
              name: guarantor.name,
              document: formatCpf(guarantor.cpf),
            },
          ]
        : []),
    ],
  }
}
