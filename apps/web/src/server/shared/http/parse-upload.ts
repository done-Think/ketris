import {
  uploadedImageMaxBytes,
  uploadedImageMultipartAllowanceBytes,
  uploadedImageTooLargeMessage,
} from '../config/uploaded-images'
import { AppError } from '@server/shared/errors'
import { uploadedFileSchema } from '../schemas/uploaded-file.schema'
import { RequestValidationError } from './parse-body'

export class UploadLengthRequiredError extends AppError {
  constructor() {
    super('Não foi possível conferir o tamanho do arquivo. Envie novamente.', {
      status: 411,
      code: 'UPLOAD_LENGTH_REQUIRED',
    })
  }
}

export class UploadTooLargeError extends AppError {
  constructor() {
    super(uploadedImageTooLargeMessage, { status: 413, code: 'UPLOAD_TOO_LARGE' })
  }
}

export class InvalidMultipartBodyError extends AppError {
  constructor() {
    super('Envie o arquivo como multipart/form-data.', {
      status: 400,
      code: 'INVALID_MULTIPART_BODY',
    })
  }
}

export async function readImageUploadForm(request: Request): Promise<FormData> {
  const declaredLength = request.headers.get('content-length')
  if (!declaredLength || !/^\d+$/.test(declaredLength)) throw new UploadLengthRequiredError()
  if (Number(declaredLength) > uploadedImageMaxBytes + uploadedImageMultipartAllowanceBytes)
    throw new UploadTooLargeError()
  try {
    return await request.formData()
  } catch {
    // Corpo JSON, vazio ou multipart malformado: erro do cliente, não 500.
    throw new InvalidMultipartBodyError()
  }
}

export function parseUploadedFile(form: FormData): File {
  const result = uploadedFileSchema.safeParse(form.get('file'))
  if (!result.success)
    throw RequestValidationError.fromZod(
      result.error.issues.map((issue) => ({ ...issue, path: ['file'] })),
    )
  return result.data
}
