import type { ApiOwnerStatement, ApiOwnerStatementProperty } from './service'

export interface OwnerStatementKpisProps {
  totals: ApiOwnerStatement['totals']
}

export interface OwnerStatementPropertyCardProps {
  property: ApiOwnerStatementProperty
}

export type OwnerStatementReceivedTableProps = Pick<ApiOwnerStatementProperty, 'received'>

export type OwnerStatementOpenTableProps = Pick<ApiOwnerStatementProperty, 'open'>
