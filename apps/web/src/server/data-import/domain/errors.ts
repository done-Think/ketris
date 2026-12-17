import { AppError, ForbiddenError } from '@server/shared/errors'
import { spreadsheetTooLargeMessage } from '@server/shared/config/uploaded-spreadsheets'

export class SpreadsheetFormatUnsupportedError extends AppError {
  constructor() {
    super('O arquivo não foi lido: envie a planilha salva como CSV.', {
      status: 415,
      code: 'SPREADSHEET_FORMAT_UNSUPPORTED',
    })
  }
}

export class SpreadsheetMalformedError extends AppError {
  constructor() {
    super('A planilha tem uma célula com aspas sem fechamento.', {
      status: 400,
      code: 'SPREADSHEET_MALFORMED',
    })
  }
}

export class SpreadsheetTooLargeError extends AppError {
  constructor() {
    super(spreadsheetTooLargeMessage, { status: 413, code: 'UPLOAD_TOO_LARGE' })
  }
}

export class SpreadsheetEmptyError extends AppError {
  constructor() {
    super('A planilha não tem linhas para importar.', {
      status: 422,
      code: 'SPREADSHEET_EMPTY',
    })
  }
}

export class SpreadsheetTooManyRowsError extends AppError {
  constructor(maxRows: number) {
    super(`A planilha passa do limite de ${maxRows} linhas.`, {
      status: 422,
      code: 'SPREADSHEET_TOO_MANY_ROWS',
    })
  }
}

export class SpreadsheetColumnsMissingError extends AppError {
  constructor(missingHeaders: string[]) {
    super(`Faltam colunas do modelo: ${missingHeaders.join(', ')}.`, {
      status: 422,
      code: 'SPREADSHEET_COLUMNS_MISSING',
    })
  }
}

export class SpreadsheetImportForbiddenError extends ForbiddenError {
  constructor() {
    super('Só o gestor da imobiliária importa planilhas.')
  }
}

export class ImportRowInProgressError extends AppError {
  constructor() {
    super('Esta linha está sendo importada por outro envio. Tente de novo em alguns minutos.', {
      status: 409,
      code: 'IMPORT_ROW_IN_PROGRESS',
    })
  }
}

export class ImportOwnerContactNotFoundError extends AppError {
  constructor() {
    super('Nenhum contato ativo com o e-mail do proprietário. Importe os contatos antes.', {
      status: 422,
      code: 'IMPORT_OWNER_CONTACT_NOT_FOUND',
    })
  }
}

export class ImportPropertyNotFoundError extends AppError {
  constructor() {
    super('Nenhum imóvel importado com esse código. Importe os imóveis antes.', {
      status: 422,
      code: 'IMPORT_PROPERTY_NOT_FOUND',
    })
  }
}
