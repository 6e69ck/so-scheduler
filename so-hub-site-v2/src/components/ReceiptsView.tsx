import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, Loader2, X } from 'lucide-react';
import type { HubApiClient } from '../lib/api';
import { formatCadCents } from '../lib/format';
import type { ReceiptRecord, ReceiptUserSummary, ReimbursementRecord, User } from '../lib/types';

export function ReceiptsView({
  currentUser,
  token,
  api,
}: {
  currentUser: User;
  token: string;
  api: HubApiClient;
}) {
  const isAdmin = currentUser.role === 'admin';
  const [subTab, setSubTab] = useState<'receipts' | 'users' | 'reimbursements'>('receipts');
  const [showAll, setShowAll] = useState(false);
  const [filterUserId, setFilterUserId] = useState<string>('');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [userSummaries, setUserSummaries] = useState<ReceiptUserSummary[]>([]);
  const [reimbursements, setReimbursements] = useState<ReimbursementRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<{ receipt: ReceiptRecord; imageUrl: string | null } | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editDisapproved, setEditDisapproved] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [recRes, reimbRes, usersRes] = await Promise.all([
        api.listReceipts(token, {
          scope: isAdmin ? 'all' : 'mine',
          showAll,
          ...(filterUserId ? { userId: filterUserId } : {}),
          sort: sortBy,
          order: sortOrder,
        }),
        api.reimbursements(token, isAdmin ? 'all' : 'mine'),
        isAdmin ? api.receiptUsers(token) : Promise.resolve({ users: [] }),
      ]);
      setReceipts(recRes.receipts);
      setReimbursements(reimbRes.reimbursements);
      setUserSummaries(usersRes.users);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load receipts.');
    } finally {
      setLoading(false);
    }
  }, [api, token, isAdmin, showAll, filterUserId, sortBy, sortOrder]);

  useEffect(() => {
    void load();
  }, [load]);

  async function inspectReceipt(id: string) {
    try {
      const res = await api.receiptDetails(token, id);
      setSelected(res);
      setEditAmount((res.receipt.amountCents / 100).toFixed(2));
      setEditDesc(res.receipt.description);
      setEditDate(res.receipt.transactionDate || '');
      setEditDisapproved(Boolean(res.receipt.disapproved));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not load receipt.');
    }
  }

  async function saveAmendment(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const cents = Math.round(Number(editAmount) * 100);
    if (!Number.isFinite(cents) || cents <= 0) {
      alert('Enter a valid CAD amount.');
      return;
    }
    setSaving(true);
    try {
      await api.amendReceipt(token, selected.receipt.id, {
        expectedVersion: selected.receipt.version,
        expectedUpdatedAt: selected.receipt.updatedAt || selected.receipt.submittedAt,
        amountCents: cents,
        description: editDesc.trim(),
        transactionDate: editDate.trim() || null,
        disapproved: editDisapproved,
      });
      setSelected(null);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not update receipt.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[#cdd6f4]">{isAdmin ? 'Accounting & Receipts' : 'Receipts & Reimbursements'}</h2>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setSubTab('receipts')} className={`rounded px-3 py-1 text-xs font-semibold ${subTab === 'receipts' ? 'bg-[#cba6f7] text-[#11111b]' : 'bg-[#181825] text-[#a6adc8]'}`}>
            Receipts
          </button>
          {isAdmin ? (
            <button type="button" onClick={() => setSubTab('users')} className={`rounded px-3 py-1 text-xs font-semibold ${subTab === 'users' ? 'bg-[#cba6f7] text-[#11111b]' : 'bg-[#181825] text-[#a6adc8]'}`}>
              Pending by User
            </button>
          ) : null}
          <button type="button" onClick={() => setSubTab('reimbursements')} className={`rounded px-3 py-1 text-xs font-semibold ${subTab === 'reimbursements' ? 'bg-[#cba6f7] text-[#11111b]' : 'bg-[#181825] text-[#a6adc8]'}`}>
            Reimbursements
          </button>
        </div>
      </div>

      {subTab === 'receipts' ? (
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#a6adc8]">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'date' | 'amount')} className="rounded border border-[#313244] bg-[#181825] px-2 py-1 text-[#cdd6f4]">
            <option value="date">Sort: Date</option>
            <option value="amount">Sort: Amount</option>
          </select>
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')} className="rounded border border-[#313244] bg-[#181825] px-2 py-1 text-[#cdd6f4]">
            <option value="desc">Newest / Highest</option>
            <option value="asc">Oldest / Lowest</option>
          </select>
          {isAdmin ? (
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
              Include disapproved
            </label>
          ) : null}
          {filterUserId ? (
            <button type="button" onClick={() => setFilterUserId('')} className="text-[#cba6f7]">Clear user filter</button>
          ) : null}
        </div>
      ) : null}

      {loadError ? (
        <div className="flex items-center justify-between rounded border border-[#f38ba8]/40 bg-[#f38ba8]/10 p-3 text-xs text-[#f38ba8]">
          <span>{loadError}</span>
          <button type="button" onClick={() => { void load(); }} className="font-semibold underline">Retry</button>
        </div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="animate-spin text-[#cba6f7]" /></div>
      ) : subTab === 'receipts' ? (
        receipts.length === 0 ? (
          <div className="rounded border border-[#313244] bg-[#181825] p-6 text-center text-xs text-[#a6adc8]">
            No receipts found. New receipt scans can be uploaded from the mobile app.
          </div>
        ) : (
          <div className="space-y-2">
            {receipts.map((rec) => (
              <div key={rec.id} className="flex items-center justify-between gap-3 rounded border border-[#313244] bg-[#181825] p-3">
                <div>
                  <p className="text-sm font-semibold text-[#cdd6f4]">
                    {formatCadCents(rec.amountCents)} CAD · {rec.description}
                    {rec.disapproved ? <span className="ml-2 text-xs text-[#f38ba8]">(Disapproved)</span> : null}
                  </p>
                  <p className="text-xs text-[#a6adc8]">
                    {isAdmin && rec.userDisplayName ? `${rec.userDisplayName} · ` : ''}
                    Date: {rec.receiptDate.slice(0, 10)} {rec.reimbursementId ? '· Reimbursed' : '· Pending'}
                  </p>
                </div>
                <button type="button" onClick={() => { void inspectReceipt(rec.id); }} className="inline-flex items-center gap-1 rounded border border-[#313244] bg-[#1e1e2e] px-2.5 py-1.5 text-xs text-[#cba6f7]">
                  <Eye size={13} /> Inspect
                </button>
              </div>
            ))}
          </div>
        )
      ) : subTab === 'users' ? (
        <div className="space-y-2">
          {userSummaries.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => { setFilterUserId(u.id); setSubTab('receipts'); }}
              className="flex w-full items-center justify-between rounded border border-[#313244] bg-[#181825] p-3 text-left text-xs hover:border-[#cba6f7]/50"
            >
              <div>
                <p className="text-sm font-semibold text-[#cdd6f4]">{u.displayName}</p>
                <p className="text-[#a6adc8]">
                  {u.lastReimbursementAt ? `Last activity ${u.lastReimbursementAt.slice(0, 10)}` : 'No prior reimbursement'}
                </p>
              </div>
              <span className="text-sm font-bold text-[#cba6f7]">{formatCadCents(u.pendingCents)}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {reimbursements.length === 0 ? (
            <div className="rounded border border-[#313244] bg-[#181825] p-6 text-center text-xs text-[#a6adc8]">No reimbursement payouts recorded.</div>
          ) : reimbursements.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded border border-[#313244] bg-[#181825] p-3 text-xs">
              <div>
                <p className="text-sm font-semibold text-[#cdd6f4]">{formatCadCents(r.amountCents)} CAD</p>
                <p className="text-[#a6adc8]">{r.paidAt.slice(0, 10)} {r.description ? `· ${r.description}` : ''}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setSelected(null)}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#313244] bg-[#181825] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#cdd6f4]">Receipt Details</h3>
              <button type="button" onClick={() => setSelected(null)} className="text-[#a6adc8]"><X size={18} /></button>
            </div>
            {selected.imageUrl ? (
              <img src={selected.imageUrl} alt="Receipt scan" className="mb-4 max-h-72 w-full rounded border border-[#313244] bg-black object-contain" />
            ) : (
              <p className="mb-4 text-xs text-[#a6adc8]">Receipt image unavailable.</p>
            )}
            {isAdmin ? (
              <form onSubmit={(e) => { void saveAmendment(e); }} className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs text-[#a6adc8]">Amount (CAD)</label>
                    <input type="number" step="0.01" required value={editAmount} onChange={(e) => setEditAmount(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#a6adc8]">Transaction Date</label>
                    <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#a6adc8]">Description</label>
                  <input type="text" required value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[#f38ba8]">
                  <input type="checkbox" checked={editDisapproved} onChange={(e) => setEditDisapproved(e.target.checked)} />
                  Disapproved
                </label>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setSelected(null)} className="rounded border border-[#313244] px-3 py-1.5 text-xs text-[#a6adc8]">Close</button>
                  <button type="submit" disabled={saving} className="rounded bg-[#cba6f7] px-4 py-1.5 text-xs font-bold text-[#11111b] disabled:opacity-50">
                    {saving ? 'Saving…' : 'Save Amendment'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-1 text-xs text-[#cdd6f4]">
                <p>Amount: {formatCadCents(selected.receipt.amountCents)} CAD</p>
                <p>Description: {selected.receipt.description}</p>
                <p>Date: {selected.receipt.receiptDate.slice(0, 10)}</p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
