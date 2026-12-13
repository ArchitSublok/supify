import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { ClaimRow } from '../../entities/claim/ui/ClaimRow'
import { TrustPanel } from '../../entities/trust/ui/TrustPanel'
import { ComparisonScreen } from '../../features/comparison/ui/ComparisonScreen'
import { supplierRepository as defaultRepo } from './supplierRepository'

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('Supabase repository & auth flows', () => {
  function setupSupabaseMock() {
    vi.resetModules()
    const inserts = { suppliers: [], verification_tasks: [], verification_decisions: [] }
    let failTaskOnce = false
    let suppliersError = null
    let decisionsError = null
    let deferProfile = false
    let resolveProfile = null

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1', email: 'test@example.com' } }, error: null }),
        getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'user-1', email: 'verifier@example.com' } } } }),
        onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
        signUp: vi.fn().mockResolvedValue({ data: { user: { id: 'u2' }, session: null }, error: null }),
        signInWithPassword: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
        signOut: vi.fn().mockResolvedValue({}),
      },
      from: vi.fn((table) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  deferProfile
                    ? new Promise((resolve) => { resolveProfile = () => resolve({ data: { id: 'user-1', role: 'verifier', full_name: 'Vera' }, error: null }) })
                    : Promise.resolve({ data: { id: 'user-1', role: 'verifier', full_name: 'Vera' }, error: null }),
              }),
            }),
          }
        }
        if (table === 'suppliers') {
          return {
            insert: vi.fn(async (row) => {
              if (suppliersError) return { error: suppliersError }
              inserts.suppliers.push(row)
              return { error: null }
            }),
            select: () => ({
              order: async () => ({ data: [{ id: 'sup-1', legal_name: 'Sup 1', trade_name: 'Sup 1', location: 'Pune', category: 'Machining', trust: { band: 'verified', overall_score: 85 }, claims: [] }], error: null }),
            }),
          }
        }
        if (table === 'verification_tasks') {
          return {
            insert: vi.fn(async (row) => {
              if (failTaskOnce) {
                failTaskOnce = false
                return { error: { message: 'Temporary DB timeout' } }
              }
              inserts.verification_tasks.push(row)
              return { error: null }
            }),
          }
        }
        if (table === 'verification_decisions') {
          return {
            insert: vi.fn(async (row) => {
              if (decisionsError) return { error: decisionsError }
              inserts.verification_decisions.push(row)
              return { error: null }
            }),
          }
        }
        return {}
      }),
    }

    vi.doMock('./supabaseClient', () => ({
      isSupabaseConfigured: true,
      supabase: mockSupabase,
    }))

    return {
      mockSupabase,
      inserts,
      setFailTaskOnce: (val) => { failTaskOnce = val },
      setSuppliersError: (err) => { suppliersError = err },
      setDecisionsError: (err) => { decisionsError = err },
      enableDeferredProfile: () => { deferProfile = true },
      hasProfileResolver: () => typeof resolveProfile === 'function',
      triggerProfileResolve: () => resolveProfile?.(),
    }
  }

  it('reuses supplierId and avoids duplicate supplier inserts when retrying after task failure', async () => {
    const ctx = setupSupabaseMock()
    ctx.setFailTaskOnce(true)
    const { supplierRepository } = await import('./supplierRepository')

    const payload = {
      values: { legalName: 'Acme Forge Pvt Ltd', tradeName: 'Acme Forge', location: 'Pune, India', category: 'Machining', capacity: '1000', moq: '100', leadTime: '14 days' },
      evidence: [],
    }
    const idempotencyKey = '11111111-2222-3333-4444-555555555555'

    await expect(supplierRepository.submitWorkspace(payload, { idempotencyKey })).rejects.toThrow(/Temporary DB timeout/)
    expect(ctx.inserts.suppliers).toHaveLength(1)
    expect(ctx.inserts.verification_tasks).toHaveLength(0)

    const receipt = await supplierRepository.submitWorkspace(payload, { idempotencyKey })
    expect(ctx.inserts.suppliers).toHaveLength(1)
    expect(ctx.inserts.verification_tasks).toHaveLength(1)
    expect(ctx.inserts.verification_tasks[0].id).toBe(`VT-${idempotencyKey}`)
    expect(receipt.status).toBe('submitted')
    expect(receipt.id).toBe(ctx.inserts.suppliers[0].id)
  })

  it('maps 42501 RLS errors on submitWorkspace and recordVerificationDecision', async () => {
    const ctx = setupSupabaseMock()
    ctx.setSuppliersError({ code: '42501', message: 'RLS denied' })
    ctx.setDecisionsError({ code: '42501', message: 'RLS denied' })
    const { supplierRepository } = await import('./supplierRepository')

    await expect(
      supplierRepository.submitWorkspace({ values: { legalName: 'A' }, evidence: [] }, { idempotencyKey: 'k-42501' }),
    ).rejects.toThrow(/Only accounts with the Supplier role/)

    await expect(
      supplierRepository.recordVerificationDecision({ supplierId: 'sup-1', decision: 'supplier_approved' }),
    ).rejects.toThrow(/Only Verifier accounts are authorized/)
  })

  it('rejects verifier self-signup and keeps ProtectedRoute loading until profile resolves', async () => {
    const ctx = setupSupabaseMock()
    ctx.enableDeferredProfile()

    const { UserRoleProvider, UserRoleContext } = await import('../../entities/user/model/UserRoleContext')
    const { ProtectedRoute } = await import('../../app/ProtectedRoute')

    let capturedSession = null
    function Probe() {
      return (
        <UserRoleContext.Consumer>
          {(session) => {
            capturedSession = session
            return (
              <ProtectedRoute requiredRole="verifier">
                <div>Verifier Secret Console</div>
              </ProtectedRoute>
            )
          }}
        </UserRoleContext.Consumer>
      )
    }

    render(
      <UserRoleProvider>
        <Probe />
      </UserRoleProvider>,
    )

    // While profile is still loading, ProtectedRoute must NOT flash "Verifier access required"
    await waitFor(() => expect(ctx.hasProfileResolver()).toBe(true))
    expect(screen.queryByText(/Verifier access required/i)).not.toBeInTheDocument()

    await act(async () => {
      ctx.triggerProfileResolve()
    })

    expect(await screen.findByText('Verifier Secret Console')).toBeVisible()

    // Attempting to sign up with role: 'verifier' must downgrade to 'buyer'
    await act(async () => {
      await capturedSession.signUp({ email: 'attacker@example.com', password: 'secret', fullName: 'Eve', role: 'verifier' })
    })
    expect(ctx.mockSupabase.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: { data: { full_name: 'Eve', role: 'buyer' } },
      }),
    )
  })
})

describe('UI regression fixes', () => {
  it('ClaimRow Close button does not re-open the evidence modal', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    const onOpenEvidence = vi.fn()
    const claim = {
      key: 'gst',
      label: 'GST registration',
      value: '27AAA',
      state: 'verified',
      methodLabel: 'Registry check',
      evidenceCount: 1,
      evidence: [{ label: 'GST PDF', kindLabel: 'Document', issuedOn: '2026-01-01' }],
    }

    render(<ClaimRow claim={claim} isOpen={true} onToggle={onToggle} onOpenEvidence={onOpenEvidence} />)
    await user.click(screen.getByRole('button', { name: /Close/i }))
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(onOpenEvidence).not.toHaveBeenCalled()
  })

  it('TrustPanel renders safely when validUntil is an invalid date string', () => {
    render(
      <TrustPanel
        trust={{
          band: 'verified',
          methodLabel: 'Registry check',
          lastChecked: 'Today',
          validUntil: 'not-a-real-date',
          overallScore: 80,
          pillars: [],
          gatesApplied: [],
        }}
      />,
    )
    expect(screen.getByText('Validity unavailable')).toBeVisible()
  })

  it('ComparisonScreen "+ Add Another" keeps the selected supplier instead of replacing it', async () => {
    const user = userEvent.setup()
    vi.spyOn(defaultRepo, 'search').mockResolvedValue([
      { id: 'sup-1', tradeName: 'Alpha', category: 'Machining', location: 'Pune', trust: { band: 'verified' }, claims: [] },
      { id: 'sup-2', tradeName: 'Beta', category: 'Packaging', location: 'Surat', trust: { band: 'basic' }, claims: [] },
      { id: 'sup-3', tradeName: 'Gamma', category: 'Fasteners', location: 'Ludhiana', trust: { band: 'audited' }, claims: [] },
    ])

    render(
      <MemoryRouter initialEntries={['/compare?ids=sup-3']}>
        <ComparisonScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Viewing/i)).toBeVisible()
    await user.click(screen.getByRole('button', { name: '+ Add Another' }))

    await waitFor(() => {
      expect(screen.getByText(/2 candidates selected/i)).toBeVisible()
    })
    // Gamma (the user's chosen supplier) must still be in the comparison table alongside Alpha
    expect(screen.getByRole('link', { name: 'Gamma' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Alpha' })).toBeVisible()
  })
})
