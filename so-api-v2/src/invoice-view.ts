import { createHash } from 'node:crypto';

export interface PublicInvoiceLineItem {
  description: string;
  amount: number;
}

export interface PublicInvoiceData {
  type: string;
  shortHash: string | null;
  snapshot: Record<string, any>;
  lineItems: PublicInvoiceLineItem[];
  contractTotal: number;
  totalDue: number;
  customLineItems: PublicInvoiceLineItem[];
  customTotal: number | null;
  createdAt: string | Date | null;
}

const PRINT_SCRIPT = "document.getElementById('print-btn')?.addEventListener('click',function(){window.print()})";
const PRINT_SCRIPT_HASH = createHash('sha256').update(PRINT_SCRIPT).digest('base64');

export const INVOICE_VIEW_CSP = `default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'sha256-${PRINT_SCRIPT_HASH}'; base-uri 'none'; frame-ancestors 'none'`;

const TERMS_SECTIONS: Array<{ title: string; items: string[] }> = [
  {
    title: 'Booking and Payment',
    items: [
      'A non-refundable deposit of 25% of the total fee is required to secure the date and time of the performance, unless otherwise specified in writing. The booking is not confirmed until this deposit has been received. Payment of the deposit constitutes acceptance of these Terms and Conditions.',
      'The remaining 75% balance is due on the day of the performance or 48 hours prior to the event, unless otherwise specified in writing.',
      'Payments may be made via cheque/Interac e-Transfer/cash, payable to Soaring Eagles Lion Dance Arts and Sports Association.',
    ],
  },
  {
    title: 'Cancellation and Refund Policy',
    items: [
      'More than 30 days notice: If the client cancels the engagement more than one (1) month prior to the scheduled performance date, the client is entitled to a full refund of the deposit.',
      'Less than 30 days notice: If the Client cancels less than one (1) month prior to the event, the 25% deposit is forfeited and will be retained by Soaring Eagles Lion Dance Arts and Sports Association.',
      'In instances where a deposit was waived or a different amount was "otherwise specified" at the time of booking, the Client remains liable for a cancellation fee equivalent to 25% of the total invoice amount if cancelled with less than 30 days of notice.',
    ],
  },
  {
    title: 'Weather Policy',
    items: [
      'In the event of weather complications outside of our control, our team will notify the Client up to one (1) hour before the scheduled show if the performance needs to be cancelled.',
      'If a show is cancelled due to weather, a rescheduling will be offered. If the show cannot be rescheduled, the deposit will be refunded in full.',
    ],
  },
  {
    title: 'Performance Logistics and Safety',
    items: [
      'The client will provide a clear, flat, and dry surface for the performance.',
      'Flooring: For the safety of the performers, we are unable to perform on wet surfaces, gravel, and polished/slippery floors without prior assessment.',
      'Height clearance: If the performance includes elements of elevation, minimum ceiling heights must be respected to allow the performance to safely occur. Minimum ceiling heights include: all performances (10-12ft), high poles (20 ft), tables and benches (16ft).',
      'The client accepts that traditional lion dance performances include loud percussion (drums, gong, cymbals), and is responsible for notifying guests of the venue of high noise levels.',
      'To prevent injury to both performers and guests, the client is responsible for maintaining a safe distance between the performance area and the audience.',
    ],
  },
  {
    title: 'Performance Delays',
    items: [
      'The team will arrive 30 minutes or earlier prior to the scheduled performance time for setup.',
      'If the event runs late and the performance is delayed more than 30 minutes from the scheduled start time, an overtime fee of $100 per one (1) hour may apply.',
    ],
  },
  {
    title: 'Contract Agreement',
    items: [
      'This quotation becomes a binding contract upon receipt of the 25% deposit (unless otherwise specified), which officially secures the performance date and time. By paying the deposit, the Client agrees to the Terms and Conditions listed above.',
    ],
  },
];

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character] || character));
}

function formatMoney(value: number): string {
  return `$${(Number.isFinite(value) ? value : 0).toFixed(2)}`;
}

function formatPhone(raw: unknown): string {
  const phone = String(raw ?? '').trim();
  if (!phone) return '';
  if (phone.startsWith('+')) {
    const spaceIdx = phone.indexOf(' ');
    if (spaceIdx !== -1) {
      const country = phone.substring(0, spaceIdx);
      const local = phone.substring(spaceIdx + 1);
      if (country === '+1' && local.length === 10) {
        return `${local.substring(0, 3)}-${local.substring(3, 6)}-${local.substring(6)}`;
      }
      if (country === '+86' && local.length === 11) {
        return `+86 ${local.substring(0, 3)}-${local.substring(3, 7)}-${local.substring(7)}`;
      }
      return `${country} ${local}`;
    }
  }
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 10) return `${cleaned.substring(0, 3)}-${cleaned.substring(3, 6)}-${cleaned.substring(6)}`;
  return phone;
}

function formatIssueDate(raw: unknown): string {
  const date = raw instanceof Date ? raw : new Date(String(raw || Date.now()));
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/Toronto',
  }).format(date);
}

function formatEventDateUtc(raw: unknown): string {
  if (!raw) return '';
  const date = raw instanceof Date ? raw : new Date(String(raw));
  if (Number.isNaN(date.getTime())) return String(raw);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function renderDetailItem(label: string, value: string, disableCloudflareEmailObfuscation = false): string {
  if (!value) return '';
  const escaped = escapeHtml(value);
  const rendered = disableCloudflareEmailObfuscation ? `<!--email_off-->${escaped}<!--/email_off-->` : escaped;
  return `
    <div class="detail-item">
      <span class="detail-label">${escapeHtml(label)}</span>
      <p class="detail-value">${rendered}</p>
    </div>`;
}

export function renderPublicInvoiceHtml(invoice: PublicInvoiceData): string {
  const snapshot = invoice.snapshot || {};
  const eventNumber = Number(snapshot.eventNumber ?? 0);
  const invoiceNumberText = eventNumber > 0 ? `#${String(Math.trunc(eventNumber)).padStart(4, '0')}` : '';
  const shortHash = invoice.shortHash || '';
  const issueDate = formatIssueDate(invoice.createdAt || new Date());
  const hasBillTo = Boolean(
    snapshot.companyName || snapshot.billingName || snapshot.clientName || snapshot.billingAddress || snapshot.billingPhone || snapshot.clientEmail,
  );
  const hasEventDetails = Boolean(snapshot.date || snapshot.startTime || snapshot.location || snapshot.show);
  const eventDate = snapshot.date ? formatEventDateUtc(snapshot.date) : '';
  const eventTime = snapshot.startTime ? `${snapshot.startTime}${snapshot.endTime ? ` - ${snapshot.endTime}` : ''}` : '';

  const itemRows = invoice.lineItems.map((item) => `
    <tr>
      <td class="item-desc-cell">
        <div class="item-desc-wrap">
          <span class="item-desc">${escapeHtml(item.description)}</span>
        </div>
      </td>
      <td class="item-amount-cell">${escapeHtml(formatMoney(item.amount))}</td>
    </tr>`).join('');

  const subtotalRow = (invoice.type === 'deposit' || invoice.type === 'remaining')
    ? `<div class="summary-meta-row"><span>Event Subtotal</span><span>${escapeHtml(formatMoney(invoice.contractTotal))}</span></div>`
    : '';
  const typeMetaRow = invoice.type === 'deposit'
    ? `<div class="summary-meta-row"><span>Deposit Due</span><span>25%</span></div>`
    : invoice.type === 'remaining'
      ? `<div class="summary-meta-row"><span>Remaining Due</span><span>75%</span></div>`
      : '';

  const notesHtml = snapshot.notes
    ? `
      <div class="notes-section">
        <h4 class="notes-heading">Notes</h4>
        <div class="notes-body">${escapeHtml(snapshot.notes)}</div>
      </div>`
    : '';

  const termsHtml = TERMS_SECTIONS.map((section) => `
    <h1>${escapeHtml(section.title)}</h1>
    <ul>
      ${section.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
    </ul>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>INVOICE ${escapeHtml(invoiceNumberText)} (${escapeHtml(shortHash)})</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,400;0,500;0,700;0,900;1,500&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      background-color: #9ca3af;
      padding: 3rem 0;
      font-family: 'Roboto', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #111827;
      -webkit-font-smoothing: antialiased;
    }
    @media (min-width: 640px) {
      body { padding-left: 1.5rem; padding-right: 1.5rem; }
    }
    .print-btn {
      position: fixed;
      bottom: 2rem;
      right: 2rem;
      z-index: 150;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 1rem 2rem;
      background-color: #111827;
      color: #ffffff;
      border-radius: 9999px;
      font-weight: 900;
      text-transform: uppercase;
      font-size: 0.875rem;
      letter-spacing: 0.1em;
      border: 2px solid rgba(255, 255, 255, 0.1);
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      cursor: pointer;
      transition: transform 0.2s ease, background-color 0.2s ease;
    }
    .print-btn:hover { background-color: #000000; transform: scale(1.05); }
    .print-btn:active { transform: scale(0.95); }
    .pages-stack {
      width: 100%;
      max-width: 100%;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2rem;
      padding-bottom: 6rem;
    }
    @media (min-width: 640px) {
      .pages-stack { gap: 3rem; }
    }
    .page-wrapper {
      width: 100%;
      overflow-x: auto;
      display: flex;
      justify-content: flex-start;
      padding: 0 1rem 1rem;
    }
    @media (min-width: 640px) {
      .page-wrapper { justify-content: center; padding-left: 0; padding-right: 0; }
    }
    .printable-area {
      background-color: #ffffff;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      width: 8.5in;
      height: 11in;
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
      overflow: hidden;
      position: relative;
      padding: 0.5in;
    }
    .page-inner {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .page-inner-terms {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 2.5rem;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 1.5rem;
    }
    .logo-lg {
      width: 5rem;
      height: 5rem;
      border-radius: 0.75rem;
      object-fit: cover;
    }
    .brand-text {
      display: flex;
      flex-direction: column;
    }
    .brand-title {
      margin: 0;
      font-size: 18pt;
      font-weight: 900;
      text-transform: uppercase;
      line-height: 1;
      color: #111827;
    }
    .brand-title .pink { color: #be185d; }
    .brand-sub {
      margin: 0.5rem 0 0;
      color: #6b7280;
      font-weight: 900;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      font-size: 12pt;
    }
    .inv-meta {
      text-align: right;
      display: flex;
      flex-direction: column;
    }
    .inv-heading {
      margin: 0;
      font-size: 18pt;
      font-weight: 700;
      letter-spacing: -0.05em;
      text-transform: uppercase;
      line-height: 1;
      color: #111827;
    }
    .inv-short {
      font-weight: 400;
      color: #9ca3af;
    }
    .inv-date {
      margin: 0.5rem 0 0;
      color: #9ca3af;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 12pt;
    }
    .details-grid {
      display: grid;
      grid-template-columns: 1fr;
      margin-bottom: 1rem;
    }
    .details-grid.two-col {
      grid-template-columns: 1fr 1fr;
      gap: 4rem;
    }
    .detail-header {
      margin: 0 0 0.5rem;
      font-size: 10pt;
      font-weight: 700;
      color: #9ca3af;
      text-transform: uppercase;
      border-bottom: 1px solid #9ca3af;
      padding-bottom: 0.25rem;
    }
    .detail-list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      font-size: 10pt;
    }
    .detail-item { margin-bottom: 0.25rem; }
    .detail-label {
      display: block;
      font-size: 9pt;
      font-weight: 700;
      color: #9ca3af;
      text-transform: uppercase;
    }
    .detail-value {
      margin: 0;
      font-size: 9pt;
      font-weight: 500;
      color: #374151;
    }
    .items-wrap { flex: 1; }
    table {
      width: 100%;
      text-align: left;
      border-collapse: collapse;
    }
    thead tr { border-bottom: 1px solid #9ca3af; }
    thead th {
      padding: 0.5rem 0;
      font-weight: 900;
      color: #9ca3af;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      font-size: 10pt;
    }
    thead th.right { text-align: right; }
    tbody tr + tr { border-top: 1px solid #f3f4f6; }
    .item-desc-cell { padding: 0.5rem 0; }
    .item-desc-wrap { display: flex; flex-direction: column; }
    .item-desc {
      font-size: 11pt;
      font-weight: 700;
      color: #111827;
    }
    .item-amount-cell {
      text-align: right;
      font-weight: 700;
      font-size: 12pt;
      color: #111827;
      padding: 0.5rem 0;
    }
    .totals-wrap {
      display: flex;
      justify-content: flex-end;
      padding-top: 0.5rem;
    }
    .totals-box {
      width: 100%;
      max-width: 280px;
      border-top: 1px solid #9ca3af;
      padding-top: 0.5rem;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    .summary-meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 9pt;
      color: #6b7280;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .total-due-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.5rem 0;
      border-top: 1px solid #e5e7eb;
    }
    .total-due-label {
      font-weight: 700;
      font-size: 12pt;
      color: #111827;
      text-transform: uppercase;
      letter-spacing: 0.1em;
    }
    .total-due-value {
      font-size: 14pt;
      font-weight: 900;
      color: #111827;
    }
    .notes-section {
      margin-top: 1rem;
      padding-top: 0.5rem;
      border-top: 1px solid #f3f4f6;
    }
    .notes-heading {
      margin: 0 0 0.5rem;
      font-size: 10pt;
      font-weight: 700;
      color: #9ca3af;
      text-transform: uppercase;
    }
    .notes-body {
      font-size: 0.875rem;
      color: #4b5563;
      white-space: pre-wrap;
      background-color: #f9fafb;
      padding: 0.5rem;
      border-radius: 0.5rem;
      border: 1px solid #f3f4f6;
      line-height: 1.625;
    }
    .contract-footer {
      margin-top: 2rem;
      padding-top: 0.5rem;
      border-top: 1px solid #f3f4f6;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .contract-heading {
      margin: 0;
      font-weight: 900;
      color: #9ca3af;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      font-size: 10pt;
    }
    .contract-copy {
      margin: 0;
      color: #6b7280;
      font-weight: 500;
      line-height: 1.625;
      font-style: italic;
      font-size: 10pt;
    }
    .terms-header {
      border-bottom: 1px solid #374151;
      padding-bottom: 1rem;
      margin-bottom: 0.25rem;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      flex-shrink: 0;
    }
    .terms-title {
      margin: 0;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: -0.05em;
      font-size: 24pt;
      color: #111827;
    }
    .terms-body {
      flex: 1;
      overflow: hidden;
    }
    .terms-markdown-container {
      font-family: 'Roboto', ui-sans-serif, system-ui, sans-serif;
      font-size: 8.5pt;
      line-height: 1.4;
      color: #374151;
    }
    .terms-markdown-container h1,
    .terms-markdown-container h2,
    .terms-markdown-container h3,
    .terms-markdown-container h4 {
      font-family: 'Roboto', ui-sans-serif, system-ui, sans-serif;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-top: 1em;
      margin-bottom: 0.1em;
      color: #111827;
    }
    .terms-markdown-container h1 { font-size: 1.25em; }
    .terms-markdown-container h2 { font-size: 1.1em; }
    .terms-markdown-container h3 { font-size: 1em; }
    .terms-markdown-container p { margin-bottom: 0.75em; text-align: justify; }
    .terms-markdown-container ul { list-style-type: disc; padding-left: 1.5em; margin-bottom: 1em; margin-top: 0; }
    .terms-markdown-container li { margin-bottom: 0.4em; }
    .terms-footer {
      margin-top: auto;
      padding-top: 2rem;
      border-top: 1px solid #f3f4f6;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-shrink: 0;
    }
    .terms-brand {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .logo-sm {
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 0.5rem;
      opacity: 0.5;
      filter: grayscale(100%);
      object-fit: cover;
    }
    .terms-brand-name {
      font-weight: 900;
      color: #d1d5db;
      text-transform: uppercase;
      letter-spacing: 0.3em;
      font-size: 10pt;
    }
    @media screen {
      .custom-scrollbar::-webkit-scrollbar { height: 6px; }
      .custom-scrollbar::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.05); }
      .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(0, 0, 0, 0.2); border-radius: 10px; }
    }
    @media print {
      @page { margin: 0; size: letter; }
      body {
        background: white !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .no-print { display: none !important; }
      .pages-stack { gap: 0 !important; padding-bottom: 0 !important; }
      .page-wrapper { padding: 0 !important; overflow: visible !important; }
      .page-break { break-before: page; page-break-before: always; }
      .notes-body { background: transparent !important; padding: 0 !important; border: none !important; }
      .printable-area {
        width: 8.5in !important;
        height: 11in !important;
        min-width: 8.5in !important;
        min-height: 11in !important;
        margin: 0 !important;
        padding: 0.5in !important;
        box-shadow: none !important;
        transform: none !important;
        position: relative !important;
        left: 0 !important;
        top: 0 !important;
      }
    }
  </style>
</head>
<body>
  <button id="print-btn" class="print-btn no-print" type="button">
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
      <path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/>
      <rect x="6" y="14" width="12" height="8" rx="1"/>
    </svg>
    Print
  </button>

  <div class="pages-stack">
    <div class="page-wrapper custom-scrollbar">
      <div class="printable-area">
        <div class="page-inner">
          <div class="header">
            <div class="brand">
              <img src="/api/v2/invoices/public/logo.jpg" alt="Logo" class="logo-lg" />
              <div class="brand-text">
                <h1 class="brand-title">The <span class="pink">Soaring Eagles</span></h1>
                <p class="brand-sub">Lion &amp; Dragon Dance</p>
              </div>
            </div>
            <div class="inv-meta">
              <h2 class="inv-heading">
                INVOICE ${escapeHtml(invoiceNumberText)} <span class="inv-short">(${escapeHtml(shortHash)})</span>
              </h2>
              <p class="inv-date">${escapeHtml(issueDate)}</p>
            </div>
          </div>

          ${(hasBillTo || hasEventDetails) ? `
          <div class="details-grid${hasBillTo && hasEventDetails ? ' two-col' : ''}">
            ${hasBillTo ? `
            <div>
              <h3 class="detail-header">Bill To</h3>
              <div class="detail-list">
                ${renderDetailItem('Company', snapshot.companyName || '')}
                ${renderDetailItem('Name', snapshot.billingName || snapshot.clientName || '')}
                ${renderDetailItem('Billing Address', snapshot.billingAddress || '')}
                ${renderDetailItem('Phone Number', snapshot.billingPhone ? formatPhone(snapshot.billingPhone) : '')}
                ${renderDetailItem('Email Address', snapshot.clientEmail || '', true)}
              </div>
            </div>` : ''}
            ${hasEventDetails ? `
            <div>
              <h3 class="detail-header">Event Details</h3>
              <div class="detail-list">
                ${renderDetailItem('Show / Performance', snapshot.show || 'N/A')}
                ${renderDetailItem('Performance Date', eventDate)}
                ${renderDetailItem('Performance Time', eventTime)}
                ${renderDetailItem('Location', snapshot.location || 'N/A')}
              </div>
            </div>` : ''}
          </div>` : ''}

          <div class="items-wrap">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <th class="right">Amount</th>
                </tr>
              </thead>
              <tbody>${itemRows}</tbody>
            </table>

            <div class="totals-wrap">
              <div class="totals-box">
                ${subtotalRow}
                ${typeMetaRow}
                <div class="total-due-row">
                  <span class="total-due-label">Total Due</span>
                  <span class="total-due-value">${escapeHtml(formatMoney(invoice.totalDue))}</span>
                </div>
              </div>
            </div>

            ${notesHtml}
          </div>

          <div class="contract-footer">
            <h4 class="contract-heading">CONTRACT AGREEMENT</h4>
            <p class="contract-copy">Upon payment of this invoice, the client officially agrees to the full Terms and Conditions listed on the following page.</p>
          </div>
        </div>
      </div>
    </div>

    <div class="page-wrapper custom-scrollbar">
      <div class="printable-area page-break">
        <div class="page-inner-terms">
          <div class="terms-header">
            <h2 class="terms-title">Terms and Conditions</h2>
          </div>
          <div class="terms-body">
            <div class="terms-markdown-container">${termsHtml}</div>
          </div>
          <div class="terms-footer">
            <div class="terms-brand">
              <img src="/api/v2/invoices/public/logo.jpg" alt="Logo" class="logo-sm" />
              <span class="terms-brand-name">The Soaring Eagles</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <script>${PRINT_SCRIPT}</script>
</body>
</html>`;
}
