import { useRef } from 'react'

export function Tabs({ items, activeId, onChange, ariaLabel = 'Sections' }) {
  const buttonRefs = useRef([])

  const handleKeyDown = (event, index) => {
    let nextIndex = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = items.length - 1

    if (nextIndex !== null) {
      event.preventDefault()
      const next = items[nextIndex]
      onChange(next.id)
      buttonRefs.current[nextIndex]?.focus()
    }
  }

  return (
    <div role="tablist" aria-label={ariaLabel} className="flex gap-2 bg-surface-card p-1.5 rounded-xl border border-hairline">
      {items.map((item, idx) => {
        const selected = item.id === activeId
        return (
          <button
            key={item.id}
            ref={(el) => { buttonRefs.current[idx] = el }}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`font-button text-button px-4 py-2 rounded-lg transition-colors font-semibold flex items-center gap-1.5 ${
              selected ? 'bg-primary text-on-primary font-bold shadow' : 'text-primary hover:bg-surface-variant'
            }`}
          >
            {item.icon && <span className="material-symbols-outlined text-sm" aria-hidden="true">{item.icon}</span>}
            <span>{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}
