import type { ChargeExportLocale } from '../types/charge'
import type { OwnerIncomeReportLabels } from '../types/owner-income-report'

export const ownerIncomeReportLabels: Record<ChargeExportLocale, OwnerIncomeReportLabels> = {
  'pt-BR': {
    title: 'Informe de rendimentos de aluguel',
    calendarYear: 'Ano-calendário',
    owner: 'Proprietário',
    generatedAt: 'Gerado em',
    basis:
      'Valores pela data do pagamento (regime de caixa), com a multa e os juros recebidos do locatário.',
    totalReceived: 'Total recebido no ano',
    administrationFees: 'Taxa de administração paga',
    administrationFeesNote:
      'A taxa de administração ainda não é registrada no Ketris. Confira o valor com a imobiliária.',
    managedBy: 'Administrado por',
    contract: 'Contrato',
    renters: 'Locatário',
    month: 'Mês',
    received: 'Recebido',
    contractTotal: 'Total do contrato no ano',
    propertyTotal: 'Total do imóvel no ano',
    empty: 'Nenhum aluguel recebido neste ano.',
  },
  'en-US': {
    title: 'Rental income report',
    calendarYear: 'Calendar year',
    owner: 'Owner',
    generatedAt: 'Generated on',
    basis:
      'Amounts by payment date (cash basis), including the late fees and interest paid by the renter.',
    totalReceived: 'Total received in the year',
    administrationFees: 'Administration fee paid',
    administrationFeesNote:
      'Ketris does not record the administration fee yet. Check the amount with the agency.',
    managedBy: 'Managed by',
    contract: 'Contract',
    renters: 'Renter',
    month: 'Month',
    received: 'Received',
    contractTotal: 'Contract total for the year',
    propertyTotal: 'Property total for the year',
    empty: 'No rent received in this year.',
  },
  'es-ES': {
    title: 'Informe de rendimientos de alquiler',
    calendarYear: 'Año calendario',
    owner: 'Propietario',
    generatedAt: 'Generado el',
    basis:
      'Valores por fecha de pago (criterio de caja), con la multa y los intereses pagados por el inquilino.',
    totalReceived: 'Total recibido en el año',
    administrationFees: 'Comisión de administración pagada',
    administrationFeesNote:
      'Ketris todavía no registra la comisión de administración. Confirme el valor con la inmobiliaria.',
    managedBy: 'Administrado por',
    contract: 'Contrato',
    renters: 'Inquilino',
    month: 'Mes',
    received: 'Recibido',
    contractTotal: 'Total del contrato en el año',
    propertyTotal: 'Total del inmueble en el año',
    empty: 'Ningún alquiler recibido en este año.',
  },
}

export function ownerIncomeReportFileName(year: number): string {
  return `informe-rendimentos-${year}.pdf`
}
