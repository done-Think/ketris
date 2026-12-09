import { useMutation } from '@tanstack/react-query'
import { contractDocumentsService } from '../services/contract-documents-service'
import { useInvalidateContracts } from './use-invalidate-contracts'

export function useUploadContractDocument(
  contractId: string,
  onProgress: (percent: number) => void,
) {
  const invalidate = useInvalidateContracts()
  return useMutation({
    mutationFn: (file: File) => contractDocumentsService.upload(contractId, file, onProgress),
    onSuccess: invalidate,
  })
}

export function useDownloadContractDocument(contractId: string) {
  return useMutation({
    mutationFn: ({ documentId, inline }: { documentId: string; inline?: boolean }) =>
      contractDocumentsService.download(contractId, documentId, inline),
  })
}

export function useGenerateContractDocument(contractId: string) {
  const invalidate = useInvalidateContracts()
  return useMutation({
    mutationFn: () => contractDocumentsService.generate(contractId),
    onSuccess: invalidate,
  })
}
