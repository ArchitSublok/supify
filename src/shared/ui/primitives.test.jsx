import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'
import { Tabs } from './Tabs'
import { Dropdown } from './Dropdown'
import { Pagination } from './Pagination'
import { Toast } from './Toast'

describe('shared UI primitives', () => {
  it('Modal renders ARIA dialog and closes on Escape or backdrop click', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Modal isOpen onClose={onClose} title="Confirm Action"><p>Body copy</p></Modal>)

    expect(screen.getByRole('dialog', { name: 'Confirm Action' })).toBeVisible()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('modal-backdrop'))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('Tabs supports ARIA selection and ArrowRight/ArrowLeft keyboard navigation', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <Tabs
        activeId="run"
        onChange={onChange}
        items={[{ id: 'run', label: 'Run' }, { id: 'queue', label: 'Queue' }]}
      />,
    )

    const runTab = screen.getByRole('tab', { name: 'Run' })
    expect(runTab).toHaveAttribute('aria-selected', 'true')
    runTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenCalledWith('queue')
  })

  it('Dropdown opens menu, selects option, and closes on Escape', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(
      <Dropdown
        label="Role"
        value="buyer"
        onSelect={onSelect}
        options={[{ value: 'buyer', label: 'Buyer' }, { value: 'verifier', label: 'Verifier' }]}
      />,
    )

    await user.click(screen.getByRole('button', { name: /Role/i }))
    expect(screen.getByRole('menu')).toBeVisible()
    await user.click(screen.getByRole('menuitem', { name: 'Verifier' }))
    expect(onSelect).toHaveBeenCalledWith('verifier')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Role/i }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('Pagination navigates pages and disables bounds', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    render(<Pagination page={1} totalPages={2} totalItems={12} pageSize={6} onPageChange={onPageChange} />)

    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('Toast uses status/alert live regions and dismisses', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Toast message="Saved!" type="success" onClose={onClose} />)
    expect(screen.getByRole('status')).toHaveTextContent('Saved!')
    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
