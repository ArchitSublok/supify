import { useEffect, useId } from 'react'

export function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-lg' }) {
  const titleId = useId()

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="fixed inset-0" data-testid="modal-backdrop" onClick={onClose} />
      <div className={`relative z-10 w-full ${maxWidth} bg-surface-card border-2 border-primary rounded-2xl p-lg shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}>
        <div className="flex justify-between items-center pb-md border-b border-hairline mb-md">
          <h3 id={titleId} className="font-title-lg text-title-lg text-primary font-bold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-primary hover:bg-surface-variant transition-colors"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">close</span>
          </button>
        </div>
        <div className="overflow-y-auto flex-grow pr-1">
          {children}
        </div>
      </div>
    </div>
  )
}
