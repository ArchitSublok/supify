import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ComparisonScreen } from './ComparisonScreen'

const mockSuppliers = [
  {
    id: 's1',
    tradeName: 'Apex Precision',
    category: 'Machining',
    location: 'Pune, IN',
    region: 'India',
    leadTime: '14 days',
    moq: '500 units',
    capacity: '20,000 units',
    rating: 4.9,
    reviewsCount: 24,
    trust: { band: 'audited', methodLabel: 'Site audit', lastChecked: 'Today' },
    claims: [
      { key: 'iso', label: 'ISO 9001', state: 'verified' },
      { key: 'rohs', label: 'RoHS', state: 'verified' },
    ],
  },
  {
    id: 's2',
    tradeName: 'Nova Packaging',
    category: 'Packaging',
    location: 'Berlin, DE',
    region: 'Europe',
    leadTime: '21 days',
    moq: '1,000 units',
    capacity: '40,000 units',
    rating: 4.3,
    reviewsCount: 8,
    trust: { band: 'verified', methodLabel: 'Document review', lastChecked: 'Today' },
    claims: [{ key: 'iso', label: 'ISO 9001', state: 'verified' }],
  },
]

vi.mock('../../../shared/api/supplierRepository', () => ({
  supplierRepository: {
    search: vi.fn(() => Promise.resolve(mockSuppliers)),
  },
}))

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ComparisonScreen', () => {
  it('shows Top highlights, copies share link, clears selection, and handles empty filter', async () => {
    const user = userEvent.setup()
    const onShowToast = vi.fn()
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    render(
      <MemoryRouter initialEntries={['/compare?ids=s1,s2']}>
        <ComparisonScreen onShowToast={onShowToast} />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('2 candidates selected')).toBeInTheDocument()
    })

    expect(screen.getAllByText('Top')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: /copy link/i }))
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(onShowToast).toHaveBeenCalledWith('Comparison link copied to clipboard!')

    await user.type(screen.getByPlaceholderText('Filter candidates...'), 'zzzzz')
    await waitFor(() => {
      expect(screen.getByText('No matching candidates.')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /clear selection/i }))
    expect(onShowToast).toHaveBeenCalledWith('Cleared comparison selection.', 'info')
    expect(screen.getByText('No Suppliers Selected for Comparison')).toBeInTheDocument()
  })
})
