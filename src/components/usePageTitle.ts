import { useEffect } from 'react'
import { siteName } from '../config'

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} - ${siteName}` : siteName
  }, [title])
}
