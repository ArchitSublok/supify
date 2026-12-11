import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { SearchScreen } from './SearchScreen'
import { supplierRepository } from '../../../shared/api/supplierRepository'

const mockSuppliers = Array.from({ length: 8 }, (_, idx) => ({
  id: `sup-${idx + 1}`,
  legalName: `Supplier Legal ${idx + 1} Ltd`,
  tradeName: `Supplier ${idx + 1}`,
  location: idx < 4 ? 'Ludhiana, IN' : 'Stuttgart, Germany',
  region: idx < 4 ? 'India' : 'Europe',
  category: idx % 2 === 0 ? 'Machining' : 'Packaging',
  description: 'Industrial manufacturer',
  capacity: '50,000 units',
  moq: `${(idx + 1) * 100} units`,
  leadTime: `${idx < 4 ? 10 : 21} days`,
  rating: 4.5,
  reviewsCount: 10,
  themeColor: 'brand-teal',
  trust: {
    band: idx === 0 ? 'audited' : 'verified',
    method: 'third_party_api',
    methodLabel: 'Registry check',
    lastChecked: '2 days ago',
    overallScore: 88,
    pillars: [],
    gatesApplied: [],
  },
  claims: [{ key: 'iso_9001', label: 'ISO 9001:2015', value: 'Valid', state: 'verified', methodLabel: 'Document review', evidenceCount: 1, evidence: [] }],
}))

afterEach(() => {
  vi.restoreAllMocks()
})

describe('SearchScreen integration', () => {
  it('paginates suppliers and switches to page 2 via Pagination', async () => {
    const user = userEvent.setup()
    vi.spyOn(supplierRepository, 'searchPage').mockImplementation(async ({ page = 1, pageSize = 6 }) => ({
      items: mockSuppliers.slice((page - 1) * pageSize, page * pageSize),
      total: mockSuppliers.length,
      page,
      pageSize,
      totalPages: 2,
    }))

    render(<MemoryRouter initialEntries={['/search']}><SearchScreen /></MemoryRouter>)

    expect(await screen.findByText('Supplier 1')).toBeVisible()
    expect(screen.queryByText('Supplier 7')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Supplier 7')).toBeVisible()
  })

  it('supports infinite scroll mode and load more', async () => {
    const user = userEvent.setup()
    vi.spyOn(supplierRepository, 'searchPage').mockResolvedValue({
      items: mockSuppliers.slice(0, 6),
      total: mockSuppliers.length,
      page: 1,
      pageSize: 6,
      totalPages: 2,
    })
    vi.spyOn(supplierRepository, 'search').mockResolvedValue(mockSuppliers)

    render(<MemoryRouter initialEntries={['/search']}><SearchScreen /></MemoryRouter>)
    await screen.findByText('Supplier 1')

    await user.click(screen.getByRole('button', { name: 'Infinite Scroll' }))
    const loadMoreBtn = await screen.findByRole('button', { name: /Load more suppliers/i })
    await user.click(loadMoreBtn)
    expect(await screen.findByText('Supplier 8')).toBeVisible()
  })

  it('shows error state and recovers on Retry, and shows empty state when no results match', async () => {
    const user = userEvent.setup()
    const spy = vi.spyOn(supplierRepository, 'searchPage')
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 6, totalPages: 1 })

    render(<MemoryRouter initialEntries={['/search']}><SearchScreen /></MemoryRouter>)

    expect(await screen.findByRole('alert')).toHaveTextContent('Network down')
    await user.click(screen.getByRole('button', { name: 'Retry Search' }))

    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('No suppliers match your current filters')).toBeVisible()
  })
})
