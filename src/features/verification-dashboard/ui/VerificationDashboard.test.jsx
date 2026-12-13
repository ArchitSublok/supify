import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { VerificationDashboard } from './VerificationDashboard'
import { UserRoleContext } from '../../../entities/user/model/UserRoleContext'
import { supplierRepository } from '../../../shared/api/supplierRepository'
import * as externalRegistry from '../../../shared/api/externalRegistryClient'

const sampleSupplier = {
  id: 'aravind-fasteners',
  legalName: 'Aravind Precision Fasteners Private Limited',
  tradeName: 'Aravind Fasteners',
  location: 'Ludhiana, Punjab, IN',
  category: 'Industrial fasteners',
  trust: {
    band: 'verified',
    methodLabel: 'Registry check',
    lastChecked: '4 days ago',
    overallScore: 82,
    pillars: [{ name: 'Identity', score: 92 }],
    gatesApplied: [],
  },
  claims: [{ key: 'gst', label: 'GST registration', value: '03AAECA', state: 'verified' }],
}

const sampleTasks = [
  { id: 'VT-1084', supplierId: 'aravind-fasteners', claimLabel: 'Stated production capacity', state: 'in_review', priority: 'High', assignedTo: 'You', sla: 'Due in 2h', evidenceCount: 1, supplier: sampleSupplier },
]

afterEach(() => {
  vi.restoreAllMocks()
})

function renderDashboard(role = 'verifier', initialEntry = '/verification?supplier=aravind-fasteners') {
  const onShowToast = vi.fn()
  const utils = render(
    <UserRoleContext.Provider value={{ role, setRole: vi.fn() }}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <VerificationDashboard onShowToast={onShowToast} />
      </MemoryRouter>
    </UserRoleContext.Provider>,
  )
  return { ...utils, onShowToast }
}

describe('VerificationDashboard (tested dashboard component set)', () => {
  it('renders server trust score, live GLEIF third-party lookup, and enforces verifier RBAC', async () => {
    const user = userEvent.setup()
    vi.spyOn(supplierRepository, 'getById').mockResolvedValue(sampleSupplier)
    vi.spyOn(supplierRepository, 'getVerificationQueue').mockResolvedValue(sampleTasks)
    vi.spyOn(externalRegistry, 'lookupLegalEntity').mockResolvedValue({
      status: 'matched',
      provider: 'GLEIF LEI Registry',
      checkedAt: '2026-10-01T00:00:00Z',
      records: [{ lei: '335800TESTLEI000001', name: 'ARAVIND PRECISION FASTENERS', status: 'ACTIVE', jurisdiction: 'IN', city: 'Ludhiana' }],
    })

    const { onShowToast } = renderDashboard('verifier')

    expect(await screen.findByText('Aravind Fasteners')).toBeVisible()
    expect(screen.getByText('82')).toBeVisible()
    expect(await screen.findByText(/1 LEI registry record\(s\) matched/i)).toBeVisible()

    await user.click(screen.getByRole('button', { name: /Approve Supplier/i }))
    expect(screen.getByRole('button', { name: /Supplier Approved/i })).toBeDisabled()
    expect(onShowToast).toHaveBeenCalled()
  })

  it('hides Approve button for buyer role and handles external registry failure with Retry', async () => {
    const user = userEvent.setup()
    vi.spyOn(supplierRepository, 'getById').mockResolvedValue(sampleSupplier)
    vi.spyOn(supplierRepository, 'getVerificationQueue').mockResolvedValue(sampleTasks)
    const lookupSpy = vi.spyOn(externalRegistry, 'lookupLegalEntity')
      .mockRejectedValueOnce(new Error('Provider 503'))
      .mockResolvedValueOnce({ status: 'no_match', provider: 'GLEIF LEI Registry', checkedAt: '2026-10-01T00:00:00Z', records: [] })

    renderDashboard('buyer')

    expect(await screen.findByText('Only verifiers can approve suppliers.')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Approve Supplier/i })).not.toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Provider 503/i)

    await user.click(screen.getByRole('button', { name: 'Retry GLEIF check' }))
    expect(lookupSpy).toHaveBeenCalledTimes(2)
    expect(await screen.findByText(/No public GLEIF LEI record matched/i)).toBeVisible()
  })

  it('switches to Evidence Queue tab, opens shared Modal, and approves a task', async () => {
    const user = userEvent.setup()
    vi.spyOn(supplierRepository, 'getById').mockResolvedValue(sampleSupplier)
    vi.spyOn(supplierRepository, 'getVerificationQueue').mockResolvedValue(sampleTasks)
    vi.spyOn(externalRegistry, 'lookupLegalEntity').mockResolvedValue({ status: 'no_match', records: [] })

    renderDashboard('verifier')
    await screen.findByText('Aravind Fasteners')

    await user.click(screen.getByRole('tab', { name: /Evidence Queue/i }))
    expect(await screen.findByText('Evidence Review Queue')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Review' }))
    expect(screen.getByRole('dialog')).toBeVisible()

    await user.click(screen.getByRole('button', { name: /Issue Attestation/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Done')).toBeVisible()
  })

  it('prevents non-verifiers from issuing attestations in the Evidence Queue modal', async () => {
    const user = userEvent.setup()
    vi.spyOn(supplierRepository, 'getById').mockResolvedValue(sampleSupplier)
    vi.spyOn(supplierRepository, 'getVerificationQueue').mockResolvedValue(sampleTasks)
    vi.spyOn(externalRegistry, 'lookupLegalEntity').mockResolvedValue({ status: 'no_match', records: [] })

    renderDashboard('buyer', '/verification?tab=queue')
    expect(await screen.findByText('Evidence Review Queue')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Review' }))
    expect(screen.getByRole('dialog')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Issue Attestation/i })).not.toBeInTheDocument()
    expect(screen.getByText(/Only verifiers can issue attestations/i)).toBeVisible()
  })
})
