import { useEffect, useId, useRef, useState } from 'react'

export function Dropdown({ label, options, value, onSelect, align = 'right' }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const itemRefs = useRef([])
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const active = options.find((opt) => opt.value === value)

  const handleMenuKeyDown = (event, index) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      itemRefs.current[(index + 1) % options.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      itemRefs.current[(index - 1 + options.length) % options.length]?.focus()
    }
  }

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((prev) => !prev)}
        className="font-button text-button text-xs text-primary bg-surface-card border border-hairline px-3.5 py-2 rounded-lg hover:bg-surface-strong transition-colors inline-flex items-center gap-1.5 font-semibold"
      >
        <span className="text-body-muted font-normal">{label}:</span>
        <span>{active?.label || value}</span>
        <span className="material-symbols-outlined text-sm" aria-hidden="true">
          {open ? 'expand_less' : 'expand_more'}
        </span>
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} mt-2 w-44 bg-surface-card border border-hairline rounded-xl shadow-lg py-1 z-50`}
        >
          {options.map((opt, idx) => {
            const selected = opt.value === value
            return (
              <button
                key={opt.value}
                ref={(el) => { itemRefs.current[idx] = el }}
                type="button"
                role="menuitem"
                aria-current={selected ? 'true' : undefined}
                onClick={() => {
                  onSelect(opt.value)
                  setOpen(false)
                }}
                onKeyDown={(e) => handleMenuKeyDown(e, idx)}
                className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between transition-colors ${
                  selected ? 'bg-brand-mint/25 text-brand-teal font-bold' : 'text-primary hover:bg-surface-variant'
                }`}
              >
                <span>{opt.label}</span>
                {selected && <span className="material-symbols-outlined text-sm" aria-hidden="true">check</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
