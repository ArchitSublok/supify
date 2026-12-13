/**
 * Generates and downloads a valid %PDF-1.4 verification dossier for a supplier.
 */
function escapePdfText(str) {
  if (!str) return ''
  return String(str)
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\xFF]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

export function downloadVerificationPDF(supplier, overallScore = 85) {
  if (!supplier) return

  const tradeName = supplier.tradeName || supplier.trade_name || 'Supplier'
  const legalName = supplier.legalName || supplier.legal_name || tradeName
  const location = supplier.location || 'N/A'
  const category = supplier.category || 'N/A'
  const capacity = supplier.capacity || 'N/A'
  const moq = supplier.moq || 'N/A'
  const leadTime = supplier.leadTime || supplier.lead_time || 'N/A'
  const runId = `#SV-${supplier.id ? supplier.id.slice(0, 4).toUpperCase() : '0000'}`
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
  const band = supplier.trust?.band ? supplier.trust.band.toUpperCase() : 'BASIC'

  const TEAL = '0.051 0.580 0.533'
  const INK = '0.10 0.12 0.15'
  const MUTED = '0.35 0.40 0.45'
  const WHITE = '1 1 1'
  const RED = '0.73 0.10 0.10'
  const OCHRE = '0.75 0.48 0.10'
  const cmds = []

  const rect = (x, y, w, h, fill, stroke = null, lw = 0.5) => {
    cmds.push('q', `${fill} rg`)
    if (stroke) cmds.push(`${stroke} RG`, `${lw} w`, `${x} ${y} ${w} ${h} re B`)
    else cmds.push(`${x} ${y} ${w} ${h} re f`)
    cmds.push('Q')
  }

  const text = (x, y, str, size = 9, bold = false, rgb = INK) => {
    cmds.push('BT', `/${bold ? 'F2' : 'F1'} ${size} Tf`, `${rgb} rg`, `${x} ${y} Td`, `(${escapePdfText(str)}) Tj`, 'ET')
  }

  // Banner
  rect(0, 712, 612, 80, TEAL)
  text(40, 752, 'SUPIFY VERIFICATION ENGINE', 18, true, WHITE)
  text(40, 732, `OFFICIAL VERIFICATION DOSSIER & AUDIT REPORT · ${dateStr}`, 10, false, WHITE)
  text(430, 752, `RUN: ${runId}`, 12, true, WHITE)

  // Overview box + Score badge
  rect(40, 595, 532, 100, '0.95 0.96 0.98', '0.85 0.87 0.90', 1)
  text(55, 665, tradeName, 16, true)
  text(55, 647, `Legal Entity: ${legalName}   |   Location: ${location}`, 9, false, MUTED)
  text(55, 631, `Category: ${category}   |   Capacity: ${capacity}`, 9, false, MUTED)
  text(55, 615, `MOQ: ${moq}   |   Lead Time: ${leadTime}`, 9, false, MUTED)

  rect(450, 605, 110, 80, TEAL)
  text(460, 670, 'OVERALL TRUST SCORE', 8, true, WHITE)
  text(460, 635, `${overallScore}/100`, 26, true, WHITE)
  text(460, 618, `Standing: ${band}`, 8, false, WHITE)

  // Section 1: Pipeline
  text(40, 565, '1. VERIFICATION PIPELINE & AUDIT STATUS', 12, true)
  const rawClaims = supplier.claims || []
  const verifiedCount = rawClaims.filter((c) => c.state === 'verified').length
  const totalClaims = rawClaims.length
  const steps = [
    ['1. Identity & Legal Standing', band, supplier.trust?.methodLabel || 'Self-declared'],
    ['2. Sanctions & Watchlist', 'NOT CHECKED', 'No automated sanctions screening run'],
    ['3. Verification Recency', supplier.trust?.lastChecked || 'Pending check', supplier.trust?.gatesApplied?.length ? 'Trust gate active' : 'No active gates'],
    ['4. Claims & Evidence', `${verifiedCount}/${totalClaims} VERIFIED`, 'See registered claims below'],
  ]
  let y = 540
  for (const [name, status, desc] of steps) {
    rect(40, y - 5, 532, 24, '0.97 0.98 0.99', '0.88 0.90 0.92')
    text(50, y + 4, name, 9, true)
    text(240, y + 4, status, 8, true, status === 'NOT CHECKED' ? MUTED : TEAL)
    text(410, y + 4, desc, 8, false, MUTED)
    y -= 30
  }

  // Section 2: Pillars
  y -= 10
  text(40, y, '2. MULTI-PILLAR TRUST EVALUATION', 12, true)
  y -= 25
  const pillars = supplier.trust?.pillars || []
  if (pillars.length > 0) {
    const colW = 532 / pillars.length
    pillars.forEach((p, idx) => {
      const pName = Array.isArray(p) ? p[0] : (p.name || 'Pillar')
      const pScore = Array.isArray(p) ? p[1] : (p.score ?? 50)
      const px = 40 + idx * colW
      rect(px, y - 35, colW - 8, 50, '0.95 0.96 0.98', '0.85 0.87 0.90')
      text(px + 10, y - 2, String(pName).toUpperCase(), 8, false, MUTED)
      text(px + 10, y - 24, `${pScore}/100`, 16, true, TEAL)
    })
  } else {
    rect(40, y - 24, 532, 30, '0.95 0.96 0.98', '0.85 0.87 0.90')
    text(50, y - 12, 'No verification pillars scored yet.', 9, false, MUTED)
  }

  // Section 3: Claims
  y -= 60
  text(40, y, '3. REGISTERED CLAIMS & EVIDENCE LEDGER', 12, true)
  y -= 25
  const claims = rawClaims.length
    ? rawClaims
    : [{ label: 'No claims recorded', value: 'Self-declared', state: 'submitted' }]

  const claimStateMeta = {
    verified: { label: 'VERIFIED', color: TEAL },
    revoked: { label: 'REVOKED', color: RED },
    expired: { label: 'EXPIRED', color: RED },
    under_review: { label: 'UNDER REVIEW', color: OCHRE },
    needs_more_info: { label: 'NEEDS INFO', color: OCHRE },
    submitted: { label: 'SUBMITTED', color: MUTED },
  }

  claims.slice(0, 4).forEach((c) => {
    const stateInfo = claimStateMeta[c.state] || claimStateMeta.submitted
    rect(40, y - 8, 532, 26, '0.98 0.98 0.99', '0.88 0.90 0.92')
    text(50, y + 5, c.label || 'Claim', 9, true)
    text(220, y + 5, c.value || 'Self-declared', 8, false, MUTED)
    text(460, y + 5, stateInfo.label, 8, true, stateInfo.color)
    y -= 32
  })

  // Footer
  rect(40, 55, 532, 0.5, '0.85 0.87 0.90')
  text(40, 42, 'SUPIFY VERIFICATION DOSSIER · GENERATED FROM CURRENT LEDGER RECORD', 8, true, MUTED)
  text(40, 30, `Certifies the multi-pillar verification status of ${tradeName} as of ${dateStr}.`, 7, false, '0.50 0.55 0.60')

  const stream = cmds.join('\n')
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [5 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ]

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
  const offsets = objs.map((obj, idx) => {
    const pos = pdf.length
    pdf += `${idx + 1} 0 obj\n${obj}\nendobj\n`
    return pos
  })
  const xrefOffset = pdf.length
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  offsets.forEach((o) => { pdf += `${String(o).padStart(10, '0')} 00000 n \n` })
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  const bytes = Uint8Array.from(pdf, (ch) => ch.charCodeAt(0) & 0xff)
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${tradeName.replace(/[^a-zA-Z0-9_-]/g, '_')}_Verification_Dossier.pdf`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
