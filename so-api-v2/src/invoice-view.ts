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

export const INVOICE_VIEW_CSP = `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${PRINT_SCRIPT_HASH}'; base-uri 'none'; frame-ancestors 'none'`;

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
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  if (digits.length === 11 && digits.startsWith('1')) return `${digits.slice(1, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  return String(raw ?? '').trim();
}

function formatUtcDate(raw: unknown): string {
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

function formatInvoiceNumber(eventNumber: unknown): string {
  const numeric = Number(eventNumber);
  if (!Number.isFinite(numeric) || numeric <= 0) return '#0000';
  return `#${String(Math.trunc(numeric)).padStart(4, '0')}`;
}

export function renderPublicInvoiceHtml(invoice: PublicInvoiceData): string {
  const snapshot = invoice.snapshot || {};
  const invoiceNo = formatInvoiceNumber(snapshot.eventNumber);
  const shortHash = invoice.shortHash || 'CUSTOM';
  const issueDate = formatUtcDate(invoice.createdAt || new Date());
  const eventDate = formatUtcDate(snapshot.date);
  const eventEndDate = snapshot.endDate ? formatUtcDate(snapshot.endDate) : '';
  const dateDisplay = eventEndDate && eventEndDate !== eventDate ? `${eventDate} — ${eventEndDate}` : eventDate;
  const timeDisplay = [snapshot.startTime, snapshot.endTime].filter(Boolean).join(' - ');
  const phoneDisplay = formatPhone(snapshot.billingPhone);
  const typeLabel = invoice.type === 'deposit'
    ? '25% Deposit Invoice'
    : invoice.type === 'remaining'
      ? '75% Remaining Balance'
      : 'Custom Invoice';

  const billToLines = [
    snapshot.billingName || snapshot.clientName || 'Valued Client',
    snapshot.companyName,
    snapshot.billingAddress,
    phoneDisplay,
    snapshot.clientEmail,
  ].filter((line) => typeof line === 'string' && line.trim().length > 0);

  const itemRows = invoice.lineItems.length
    ? invoice.lineItems.map((item) => `
        <tr>
          <td>${escapeHtml(item.description || 'Performance Service')}</td>
          <td class="amount">${escapeHtml(formatMoney(item.amount))}</td>
        </tr>`).join('')
    : `
        <tr>
          <td>Performance Service</td>
          <td class="amount">${escapeHtml(formatMoney(invoice.totalDue))}</td>
        </tr>`;

  let summaryRows = '';
  if (invoice.type === 'deposit') {
    const remaining = invoice.contractTotal - invoice.totalDue;
    summaryRows = `
      <div class="summary-row"><span>Event Subtotal</span><span>${escapeHtml(formatMoney(invoice.contractTotal))}</span></div>
      <div class="summary-row"><span>Deposit Required (25%)</span><span>${escapeHtml(formatMoney(invoice.totalDue))}</span></div>
      <div class="summary-row muted"><span>Remaining Balance (75%)</span><span>${escapeHtml(formatMoney(remaining))}</span></div>
      <div class="summary-row total"><span>Total Due</span><span>${escapeHtml(formatMoney(invoice.totalDue))}</span></div>
    `;
  } else if (invoice.type === 'remaining') {
    const depositPaid = invoice.contractTotal - invoice.totalDue;
    summaryRows = `
      <div class="summary-row"><span>Event Subtotal</span><span>${escapeHtml(formatMoney(invoice.contractTotal))}</span></div>
      <div class="summary-row muted"><span>Less 25% Deposit</span><span>-${escapeHtml(formatMoney(depositPaid))}</span></div>
      <div class="summary-row total"><span>Total Due (75%)</span><span>${escapeHtml(formatMoney(invoice.totalDue))}</span></div>
    `;
  } else {
    summaryRows = `
      <div class="summary-row total"><span>Total Due</span><span>${escapeHtml(formatMoney(invoice.totalDue))}</span></div>
    `;
  }

  const notesHtml = snapshot.notes
    ? `<div class="notes-box"><div class="section-label">Notes</div><p>${escapeHtml(snapshot.notes)}</p></div>`
    : '';

  const termsHtml = TERMS_SECTIONS.map((section) => `
    <div class="terms-section">
      <h3>${escapeHtml(section.title)}</h3>
      <ul>
        ${section.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
      </ul>
    </div>
  `).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Invoice ${escapeHtml(invoiceNo)} (${escapeHtml(shortHash)}) · The Soaring Eagles</title>
  <style>
    @page { size: letter; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      background: #e5e7eb;
      color: #111827;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 8.5in;
      margin: 0 auto 16px;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .print-btn {
      appearance: none;
      border: 0;
      border-radius: 8px;
      background: #991b1b;
      color: #ffffff;
      font-size: 13px;
      font-weight: 700;
      padding: 10px 16px;
      cursor: pointer;
      letter-spacing: 0.02em;
    }
    .print-btn:hover { background: #7f1d1d; }
    .page {
      width: 8.5in;
      min-height: 11in;
      margin: 0 auto 24px;
      padding: 0.65in 0.7in;
      background: #ffffff;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.12);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .page-terms {
      page-break-before: always;
      break-before: page;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #991b1b;
      padding-bottom: 18px;
      margin-bottom: 24px;
      gap: 24px;
    }
    .brand-title {
      margin: 0;
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #111827;
    }
    .brand-sub {
      margin: 4px 0 0;
      font-size: 13px;
      font-weight: 600;
      color: #991b1b;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .brand-org {
      margin: 6px 0 0;
      font-size: 12px;
      color: #4b5563;
    }
    .inv-meta {
      text-align: right;
    }
    .inv-word {
      margin: 0;
      font-size: 26px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #991b1b;
    }
    .inv-number {
      margin: 4px 0 0;
      font-size: 15px;
      font-weight: 700;
      color: #111827;
    }
    .inv-date {
      margin: 4px 0 8px;
      font-size: 12px;
      color: #4b5563;
    }
    .badge {
      display: inline-block;
      background: #fef2f2;
      color: #991b1b;
      border: 1px solid #fecaca;
      border-radius: 999px;
      padding: 3px 10px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-bottom: 24px;
    }
    .info-card {
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      padding: 14px 16px;
    }
    .section-label {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #6b7280;
      margin-bottom: 8px;
    }
    .info-line {
      margin: 2px 0;
      font-size: 13px;
      color: #1f2937;
    }
    .info-line strong { color: #111827; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    thead th {
      text-align: left;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #ffffff;
      background: #111827;
      padding: 10px 14px;
    }
    thead th.amount, tbody td.amount { text-align: right; }
    tbody td {
      padding: 12px 14px;
      border-bottom: 1px solid #e5e7eb;
      font-size: 14px;
      color: #111827;
    }
    .summary-wrap {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 20px;
    }
    .summary-box {
      width: 310px;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      padding: 12px 16px;
      background: #f9fafb;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      padding: 4px 0;
      color: #1f2937;
    }
    .summary-row.muted { color: #6b7280; }
    .summary-row.total {
      border-top: 2px solid #111827;
      margin-top: 8px;
      padding-top: 10px;
      font-size: 16px;
      font-weight: 800;
      color: #991b1b;
    }
    .notes-box {
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 20px;
      background: #fffbeb;
    }
    .notes-box p {
      margin: 0;
      font-size: 13px;
      color: #374151;
      white-space: pre-wrap;
    }
    .footer {
      border-top: 1px solid #e5e7eb;
      padding-top: 14px;
      font-size: 12px;
      color: #4b5563;
    }
    .footer p { margin: 4px 0; }
    .terms-header {
      border-bottom: 2px solid #991b1b;
      padding-bottom: 10px;
      margin-bottom: 16px;
    }
    .terms-header h2 {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      color: #111827;
    }
    .terms-header p {
      margin: 4px 0 0;
      font-size: 12px;
      color: #6b7280;
    }
    .terms-section { margin-bottom: 14px; }
    .terms-section h3 {
      margin: 0 0 6px;
      font-size: 13px;
      font-weight: 800;
      color: #991b1b;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .terms-section ul {
      margin: 0;
      padding-left: 18px;
    }
    .terms-section li {
      font-size: 11.5px;
      color: #374151;
      margin-bottom: 4px;
      line-height: 1.4;
    }
    @media (max-width: 860px) {
      body { padding: 12px 8px 24px; }
      .page { width: 100%; min-height: auto; padding: 24px 18px; }
      .header, .info-grid { grid-template-columns: 1fr; flex-direction: column; }
      .inv-meta { text-align: left; }
      .summary-box { width: 100%; }
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .no-print { display: none !important; }
      .page { box-shadow: none; margin: 0; width: 8.5in; min-height: 11in; }
    }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <button id="print-btn" class="print-btn" type="button">Print / Save PDF</button>
  </div>

  <main class="page">
    <div>
      <header class="header">
        <div>
          <h1 class="brand-title">The Soaring Eagles</h1>
          <p class="brand-sub">Lion &amp; Dragon Dance</p>
          <p class="brand-org">Soaring Eagles Lion Dance Arts and Sports Association</p>
        </div>
        <div class="inv-meta">
          <p class="inv-word">INVOICE</p>
          <p class="inv-number">Invoice ${escapeHtml(invoiceNo)} (${escapeHtml(shortHash)})</p>
          <p class="inv-date">Issued: ${escapeHtml(issueDate)}</p>
          <span class="badge">${escapeHtml(typeLabel)}</span>
        </div>
      </header>

      <section class="info-grid">
        <div class="info-card">
          <div class="section-label">Bill To</div>
          ${billToLines.map((line, index) => `<p class="info-line">${index === 0 ? `<strong>${escapeHtml(line)}</strong>` : escapeHtml(line)}</p>`).join('')}
        </div>
        <div class="info-card">
          <div class="section-label">Event Details</div>
          <p class="info-line"><strong>${escapeHtml(snapshot.show || 'Custom Performance')}</strong></p>
          ${dateDisplay ? `<p class="info-line">Date: ${escapeHtml(dateDisplay)}</p>` : ''}
          ${timeDisplay ? `<p class="info-line">Time: ${escapeHtml(timeDisplay)}</p>` : ''}
          ${snapshot.location ? `<p class="info-line">Location: ${escapeHtml(snapshot.location)}</p>` : ''}
        </div>
      </section>

      <table>
        <thead>
          <tr>
            <th>Description</th>
            <th class="amount">Amount</th>
          </tr>
        </thead>
        <tbody>${itemRows}</tbody>
      </table>

      <div class="summary-wrap">
        <div class="summary-box">${summaryRows}</div>
      </div>

      ${notesHtml}
    </div>

    <footer class="footer">
      <p><strong>Payment Instructions:</strong> Payments may be made via cheque, Interac e-Transfer, or cash, payable to <strong>Soaring Eagles Lion Dance Arts and Sports Association</strong>.</p>
      <p><strong>Contract Agreement:</strong> By paying the deposit or balance, the Client agrees to the Terms and Conditions on Page 2 of this invoice.</p>
    </footer>
  </main>

  <section class="page page-terms">
    <div>
      <div class="terms-header">
        <h2>Terms and Conditions</h2>
        <p>The Soaring Eagles Lion Dance Arts and Sports Association · Reference ${escapeHtml(invoiceNo)} (${escapeHtml(shortHash)})</p>
      </div>
      ${termsHtml}
    </div>
    <footer class="footer">
      <p>Invoice ${escapeHtml(invoiceNo)} (${escapeHtml(shortHash)}) · Page 2 of 2</p>
    </footer>
  </section>

  <script>${PRINT_SCRIPT}</script>
</body>
</html>`;
}
