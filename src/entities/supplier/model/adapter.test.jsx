import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { toSupplier, toVerificationTask } from './adapter'
import { TrustBand } from '../../trust/ui/TrustBand'
import { ClaimRow } from '../../claim/ui/ClaimRow'

const adversarialWire = {
  id: 'kalyani-textiles',
  legal_name: 'Kalyani Textile Mills Unit II Omkar Works Wardha Road Nagpur Maharashtra',
  trade_name: 'Kalyani Textiles',
  location: 'Nagpur, Maharashtra, IN',
  region: 'India',
  category: 'Technical textiles',
  capacity: '120,000 metres / month',
  moq: '5,000 metres',
  lead_time: '18 days',
  trust: {
    band: 'basic',
    method: 'document_review',
    verified_at: '2026-05-10T09:00:00Z',
    valid_until: '2026-08-10T09:00:00Z',
    last_checked: '3 months ago',
    overall_score: 48,
    pillars: [['Identity', 66], ['Quality', 34]],
    gates_applied: ['A prior attestation has lapsed'],
  },
  claims: [
    {
      key: 'gst_registration',
      label: 'GST registration',
      value: '27AAECK9371L1ZQ',
      state: 'expired',
      method: 'third_party_api',
      verified_at: '2026-05-10T09:00:00Z',
      valid_until: '2026-08-02T09:00:00Z',
      evidence_count: 2,
      evidence: [
        { kind: 'registry_response', label: 'GSTN lookup', issued_on: '2026-05-10' },
        { kind: 'document', label: 'GST certificate', issued_on: '2024-01-12' },
      ],
    },
  ],
}

describe('supplier adapter', () => {
  it('maps wire shapes to domain objects without leaking snake_case', () => {
    const supplier = toSupplier(adversarialWire)
    expect(supplier.tradeName).toBe('Kalyani Textiles')
    expect(supplier.leadTime).toBe('18 days')
    expect(supplier.trust.overallScore).toBe(48)
    expect(supplier.trust.methodLabel).toBe('Document review')
    expect(supplier.claims[0].methodLabel).toBe('Registry check')

    const task = toVerificationTask(
      { id: 'VT-1', supplier_id: 'kalyani-textiles', claim_key: 'gst_registration', claim_label: 'GST', state: 'in_review', priority: 'High', assigned_to: 'You', sla: 'Today', evidence_count: 2 },
      adversarialWire,
    )
    expect(task.supplier.tradeName).toBe('Kalyani Textiles')
    expect(task.evidenceCount).toBe(2)
  })
})

describe('entity trust components', () => {
  it('TrustBand renders state text, method, and recency (never colour alone)', () => {
    const supplier = toSupplier(adversarialWire)
    render(<TrustBand trust={supplier.trust} />)
    expect(screen.getByText('Basic Standing')).toBeVisible()
    expect(screen.getByText('Document review')).toBeVisible()
    expect(screen.getByText('3 months ago')).toBeVisible()
  })

  it('ClaimRow renders expired state, method, evidence list, and invokes inspect handler', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    const supplier = toSupplier(adversarialWire)
    render(<ClaimRow claim={supplier.claims[0]} isOpen onToggle={onToggle} />)

    expect(screen.getByText('Expired')).toBeVisible()
    expect(screen.getByText('Registry check')).toBeVisible()
    expect(screen.getByText('GSTN lookup')).toBeVisible()
    await user.click(screen.getByRole('button', { name: /Close/i }))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })
})
