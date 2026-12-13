import { describe, it, expect, vi } from 'vitest'
import { downloadVerificationPDF } from './downloadVerificationPDF'

describe('downloadVerificationPDF', () => {
  it('creates and clicks a download link with a valid PDF blob', () => {
    let clicked = false
    let downloadAttr = ''
    let hrefAttr = ''

    const mockAnchor = {
      set href(val) { hrefAttr = val },
      get href() { return hrefAttr },
      set download(val) { downloadAttr = val },
      get download() { return downloadAttr },
      click: () => { clicked = true }
    }

    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'a') return mockAnchor
      return document.createElement(tag)
    })

    const appendChildSpy = vi.spyOn(document.body, 'appendChild').mockImplementation(() => {})
    const removeChildSpy = vi.spyOn(document.body, 'removeChild').mockImplementation(() => {})

    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-pdf-url')
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    const monarchSupplier = {
      id: 'monarch-industrial',
      legal_name: 'Monarch Industrial Components LLP',
      trade_name: 'Monarch Industrial',
      location: 'Rajkot, Gujarat, IN',
      category: 'Precision machined parts',
      capacity: '35,000 components / month',
      moq: '500 units',
      lead_time: '21 days',
      trust: {
        band: 'basic',
        pillars: [
          ['Identity', 74],
          ['Legal', 57],
          ['Quality', 18],
          ['Capability', 26]
        ]
      },
      claims: [
        {
          label: 'GST registration',
          value: '24AAXFM9104Q1ZN',
          state: 'verified'
        }
      ]
    }

    downloadVerificationPDF(monarchSupplier, 45)

    expect(createObjectURLSpy).toHaveBeenCalled()
    const createdBlob = createObjectURLSpy.mock.calls[0][0]
    expect(createdBlob.type).toBe('application/pdf')
    expect(downloadAttr).toBe('Monarch_Industrial_Verification_Dossier.pdf')
    expect(clicked).toBe(true)
    expect(appendChildSpy).toHaveBeenCalled()
    expect(removeChildSpy).toHaveBeenCalled()
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:test-pdf-url')

    appendChildSpy.mockRestore()
    removeChildSpy.mockRestore()
    createObjectURLSpy.mockRestore()
    revokeObjectURLSpy.mockRestore()
    vi.restoreAllMocks()
  })

  it('handles empty or missing supplier gracefully', () => {
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL')
    downloadVerificationPDF(null)
    expect(createObjectURLSpy).not.toHaveBeenCalled()
    createObjectURLSpy.mockRestore()
  })

  it('prints honest sanctions status and real revoked/expired claim states in the PDF', async () => {
    const mockAnchor = { href: '', download: '', click: vi.fn() }
    vi.spyOn(document, 'createElement').mockImplementation((tag) => (tag === 'a' ? mockAnchor : document.createElement(tag)))
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => {})
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => {})
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:honest-pdf')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    downloadVerificationPDF({
      id: 'deccan-polymers',
      tradeName: 'Deccan Polymers',
      legalName: 'Deccan Polymers Ltd',
      trust: { band: 'unverified', pillars: [] },
      claims: [
        { label: 'ISO 9001', value: 'ISO-123', state: 'revoked' },
        { label: 'GST Registration', value: '27AAA', state: 'expired' },
      ],
    }, 10)

    const blob = createObjectURLSpy.mock.calls[0][0]
    const pdfText = new TextDecoder('latin1').decode(await blob.arrayBuffer())
    expect(pdfText).toContain('NOT CHECKED')
    expect(pdfText).toContain('REVOKED')
    expect(pdfText).toContain('EXPIRED')
    expect(pdfText).not.toContain('CLEARED')
    expect(pdfText).not.toContain('IN REVIEW')
    vi.restoreAllMocks()
  })
})
