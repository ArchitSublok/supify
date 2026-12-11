import { useEffect, useRef } from 'react'

export function useInfiniteScroll({ hasMore, loading = false, onLoadMore, rootMargin = '120px' }) {
  const sentinelRef = useRef(null)

  useEffect(() => {
    if (!hasMore || loading || typeof IntersectionObserver === 'undefined') return
    const node = sentinelRef.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoadMore?.()
      },
      { rootMargin },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loading, onLoadMore, rootMargin])

  return sentinelRef
}
