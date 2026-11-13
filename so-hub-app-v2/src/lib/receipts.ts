import { fetch as expoFetch } from 'expo/fetch';
import { ApiClient } from './api-client';
import { API_URL } from './data';
export type Receipt = { id: string; userDisplayName?: string; version: number; userId: string; submittedBy: string; amountCents: number; currency: 'CAD'; submittedAt: string; transactionDate: string | null; description: string; imageKey: string; disapproved?: boolean; updatedAt?: string; reimbursementId?: string };
export type Reimbursement = { id: string; userId: string; amountCents: number; paidAt: string; description?: string };
export type ReceiptUser = { id: string; displayName: string; pendingCents: number; lastReimbursementAt: string | null };
export const receiptApi = new ApiClient(API_URL);
export const money = (cents: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(cents / 100);
export function parseReceiptAmount(value: string) {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error('Enter an amount with at most two decimal places.');
  const cents = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  if (cents < 1 || cents > 100_000_000) throw new Error('Enter an amount greater than zero, up to $1,000,000.');
  return cents;
}
export async function uploadReceiptScan(dataUrl: string, token: string) {
  const encoded = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  const binary = atob(encoded); const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const ticket = await receiptApi.request<{ key: string; uploadUrl: string }>('/receipts/uploads', { token, method: 'POST', body: { size: bytes.length, contentType: 'image/jpeg' } });
  const abort = new AbortController(); const timer = setTimeout(() => abort.abort(), 90_000);
  try {
    const response = await expoFetch(ticket.uploadUrl, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: bytes, signal: abort.signal });
    if (!response.ok) throw new Error('Could not upload the scan. Please try again.');
    return ticket.key;
  } catch { throw new Error("Can't upload the scan. Check your connection and try again."); }
  finally { clearTimeout(timer); }
}
