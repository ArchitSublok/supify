export function Pagination({ page, totalPages, totalItems, pageSize, onPageChange }) {
  if (totalPages <= 1) return null

  const start = (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, totalItems)
  const pages = Array.from({ length: totalPages }, (_, idx) => idx + 1)

  return (
    <nav aria-label="Pagination" className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-hairline pt-5">
      <p className="text-xs text-body-muted">
        Showing <strong className="text-primary">{start}–{end}</strong> of <strong className="text-primary">{totalItems}</strong>
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-hairline bg-surface-card text-primary hover:bg-surface-strong"
        >
          Previous
        </button>
        {pages.map((num) => (
          <button
            key={num}
            type="button"
            aria-current={num === page ? 'page' : undefined}
            onClick={() => onPageChange(num)}
            className={`w-8 h-8 text-xs font-bold rounded-lg border transition-colors ${
              num === page
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-card text-primary border-hairline hover:bg-surface-strong'
            }`}
          >
            {num}
          </button>
        ))}
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-hairline bg-surface-card text-primary hover:bg-surface-strong"
        >
          Next
        </button>
      </div>
    </nav>
  )
}
