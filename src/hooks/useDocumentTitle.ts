import { useEffect } from 'react'

// browser tab: "Page title · Destinero"
export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = [title, 'Destinero'].filter(Boolean).join(' · ')
  }, [title])
}
