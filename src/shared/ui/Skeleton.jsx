export function CardGridSkeleton({ count = 6 }) {
  return (
    <div role="status" aria-label="Loading suppliers" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="bg-surface-card border border-hairline rounded-2xl overflow-hidden motion-safe:animate-pulse">
          <div className="h-24 bg-surface-strong" />
          <div className="p-5 space-y-3">
            <div className="h-3 w-1/2 bg-surface-strong rounded" />
            <div className="h-5 w-3/4 bg-surface-strong rounded" />
            <div className="h-8 w-full bg-surface-strong rounded" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-12 bg-surface-strong rounded-xl" />
              <div className="h-12 bg-surface-strong rounded-xl" />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2">
              <div className="h-7 bg-surface-strong rounded-lg" />
              <div className="h-7 bg-surface-strong rounded-lg" />
              <div className="h-7 bg-surface-strong rounded-lg" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function ProfileSkeleton() {
  return (
    <main role="status" aria-label="Loading supplier profile" className="flex-grow w-full max-w-container-max mx-auto px-lg py-10 space-y-6 motion-safe:animate-pulse">
      <div className="h-28 bg-surface-card border border-hairline rounded-2xl" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-4">
          <div className="h-24 bg-surface-card border border-hairline rounded-xl" />
          <div className="h-44 bg-surface-card border border-hairline rounded-xl" />
        </div>
        <div className="lg:col-span-4 h-72 bg-surface-card border border-hairline rounded-xl" />
      </div>
    </main>
  )
}

export function PageSkeleton() {
  return (
    <main role="status" aria-label="Loading page" className="flex-grow w-full max-w-container-max mx-auto px-lg py-12 space-y-5 motion-safe:animate-pulse">
      <div className="h-8 w-1/3 bg-surface-strong rounded-lg" />
      <div className="h-4 w-1/2 bg-surface-strong rounded" />
      <div className="h-64 w-full bg-surface-card border border-hairline rounded-2xl" />
    </main>
  )
}
