import { useEffect, useState } from 'react'

export function useAvatarPreview(file: File | null) {
  const [preview, setPreview] = useState<string | undefined>()
  useEffect(() => {
    if (!file) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the preview is an object URL whose lifecycle (create and revoke) is tied to the selected file
      setPreview(undefined)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return preview
}
