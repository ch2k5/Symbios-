import { useEffect } from 'react'

/** Names the browser tab after the page, for tabs, history and screen readers. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title === 'Qatra' ? title : `${title} - Qatra`
  }, [title])
}
