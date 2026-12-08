import type { $Enums } from '@prisma/client'

export type ContractStatus = $Enums.ContractStatus

export type ContractType = 'RESIDENTIAL' | 'COMMERCIAL' | 'SEASONAL'

export type AdjustmentIndex = 'IPCA' | 'IGPM' | 'INPC'

export type ContractGuaranteeType = 'GUARANTOR' | 'DEPOSIT' | 'SURETY_BOND' | 'CAPITALIZATION_BOND'

export type ContractPartyRole = 'LANDLORD' | 'RENTER' | 'GUARANTOR'

export type SignatureStatus = $Enums.SignatureStatus
