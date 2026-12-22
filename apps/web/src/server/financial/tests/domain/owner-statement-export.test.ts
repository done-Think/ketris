import { describe, expect, it } from 'vitest'

import { ownerStatementFileName, ownerStatementToCsv } from '../../domain/owner-statement-export'
import { ownerStatement, ownerStatementProperty } from '../fixtures/owner-statement'

describe('ownerStatementToCsv', () => {
  it('writes one line per charge for Excel: BOM, ";" and decimal comma', () => {
    const csv = ownerStatementToCsv(ownerStatement(), 'pt-BR')
    const [header, received, open, extra] = csv.replace('﻿', '').split('\r\n')

    expect(csv.startsWith('﻿')).toBe(true)
    expect(header).toBe(
      'Imóvel;Contrato;Cobrança;Situação;Vencimento;Pagamento;Aluguel;Multa e juros;Recebido',
    )
    expect(received).toBe(
      '"Apartamento; ""Centro""";CTR-A;COB-2026-0001;Paga;10/12/2026;14/12/2026;4850,75;102,94;4953,69',
    )
    expect(open).toBe(
      '"Apartamento; ""Centro""";CTR-A;COB-2026-0002;Atrasada;28/12/2026;;3200,40;;',
    )
    expect(extra).toBe('')
  })

  it('neutralises spreadsheet formulas in the property title', () => {
    const csv = ownerStatementToCsv(
      ownerStatement([ownerStatementProperty({ propertyTitle: '=HYPERLINK("x")', open: [] })]),
      'pt-BR',
    )

    expect(csv).toContain('"\'=HYPERLINK(""x"")";CTR-A;COB-2026-0001')
  })

  it('translates headers and labels while keeping the number format', () => {
    const csv = ownerStatementToCsv(ownerStatement(), 'en-US')

    expect(csv).toContain('Property;Contract;Charge;Status;Due date;Payment;Rent')
    expect(csv).toContain(';COB-2026-0001;Paid;10/12/2026;14/12/2026;4850,75;102,94;4953,69')
    expect(csv).toContain(';COB-2026-0002;Overdue;28/12/2026;;3200,40;;')
  })

  it('keeps only the header when there is no property', () => {
    const csv = ownerStatementToCsv(ownerStatement([]), 'es-ES')

    expect(csv.replace('﻿', '').split('\r\n')).toEqual([
      'Inmueble;Contrato;Cobro;Estado;Vencimiento;Pago;Alquiler;Multa e intereses;Recibido',
      '',
    ])
  })
})

describe('ownerStatementFileName', () => {
  it('names the file by month and format', () => {
    expect(ownerStatementFileName({ year: 2026, month: 2 }, 'csv')).toBe(
      'extrato-proprietario-2026-03.csv',
    )
    expect(ownerStatementFileName({ year: 2026, month: 11 }, 'pdf')).toBe(
      'extrato-proprietario-2026-12.pdf',
    )
  })
})
