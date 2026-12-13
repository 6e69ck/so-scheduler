import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bell, Check, Edit2, ExternalLink, Loader2, Mail, MapPin, Phone, Plus, Trash2, X } from 'lucide-react';
import { resolveOriginFromApiBase, type HubApiClient } from '../lib/api';
import { formatPhone, staffingBadgeClass, torontoDate, torontoTime } from '../lib/format';
import type { Event, EventDetails, RosterMember, Show, User } from '../lib/types';
import { ShowEditorModal } from './ShowEditorModal';

export function EventDetailsModal({
  eventId,
  token,
  api,
  currentUser,
  allShows,
  users,
  onClose,
  onRsvp,
  onOpenMember,
  onChanged,
}: {
  eventId: string | null;
  token: string;
  api: HubApiClient;
  currentUser: User;
  allShows: Show[];
  users: RosterMember[];
  onClose: () => void;
  onRsvp: (eventId: string, response: 'going' | 'no') => Promise<void>;
  onOpenMember: (memberId: string) => void;
  onChanged: () => Promise<void>;
}) {
  const [details, setDetails] = useState<EventDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [txAmount, setTxAmount] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [txType, setTxType] = useState('e-transfer');
  const [txIntent, setTxIntent] = useState('payment');
  const [customInvoiceOpen, setCustomInvoiceOpen] = useState(false);
  const [customLines, setCustomLines] = useState<Array<{ description: string; amount: string }>>([{ description: '', amount: '' }]);
  const [busyAction, setBusyAction] = useState(false);

  const isAdmin = currentUser.role === 'admin';
  const apiOrigin = resolveOriginFromApiBase(api.baseUrl);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError('');
    try {
      setDetails(await api.eventDetails(token, eventId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load show details.');
    } finally {
      setLoading(false);
    }
  }, [eventId, token, api]);

  useEffect(() => {
    setDetails(null);
    setError('');
    setEditOpen(false);
    setCustomInvoiceOpen(false);
    setTxAmount('');
    setTxNotes('');
    if (eventId) void load();
  }, [eventId, load]);

  if (!eventId) return null;

  const event: Event | undefined = details?.event;
  const isGoing = event ? event.goingUserIds.includes(currentUser.id) : false;
  const isNo = event ? event.noUserIds.includes(currentUser.id) : false;

  async function handleRsvp(choice: 'going' | 'no') {
    if (!event) return;
    await onRsvp(event.id, choice);
    await load();
  }

  async function handleCreateTransaction(e: FormEvent) {
    e.preventDefault();
    if (!event) return;
    const amount = Number(txAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    setBusyAction(true);
    try {
      await api.createTransaction(token, {
        amount,
        type: txType,
        category: txIntent === 'reimbursement' ? 'reimbursement' : 'revenue',
        account: txIntent === 'fee' ? 'Fees' : txIntent === 'tip' ? 'Tips' : txIntent === 'reimbursement' ? 'Member Reimbursements' : 'Bank',
        intent: txIntent,
        date: new Date().toISOString(),
        notes: txNotes.trim(),
        receiptUrl: '',
        eventId: details?.admin?.show?._id || event.id,
      });
      setTxAmount('');
      setTxNotes('');
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not add transaction.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteTransaction(txId: string) {
    if (!window.confirm('Delete this transaction?')) return;
    setBusyAction(true);
    try {
      await api.deleteTransaction(token, txId);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not delete transaction.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCreateInvoice(type: 'deposit' | 'remaining') {
    if (!event) return;
    setBusyAction(true);
    try {
      await api.createInvoice(token, {
        eventId: details?.admin?.show?._id || event.id,
        type,
      });
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not create invoice.');
    } finally {
      setBusyAction(false);
    }
  }

  function toggleCustomInvoice() {
    if (!customInvoiceOpen) {
      const show = details?.admin?.show;
      if (show) {
        const base = Number(show.totalPrice) || 0;
        const next: Array<{ description: string; amount: string }> = [
          { description: show.show || 'Performance', amount: base.toFixed(2) },
          ...(show.surcharges || []).map((item) => {
            const raw = item.value?.trim() || '';
            const val = Number.parseFloat(raw) || 0;
            const calc = raw.endsWith('%') ? (base * val) / 100 : val;
            return { description: item.name || 'Surcharge', amount: calc.toFixed(2) };
          }),
        ];
        setCustomLines(next);
      } else {
        setCustomLines([{ description: '', amount: '' }]);
      }
    }
    setCustomInvoiceOpen(!customInvoiceOpen);
  }

  async function handleCreateCustomInvoice(e: FormEvent) {
    e.preventDefault();
    if (!event) return;
    const parsed = customLines
      .map((line) => ({ description: line.description.trim(), amount: Number(line.amount) }))
      .filter((line) => line.description && Number.isFinite(line.amount));
    if (!parsed.length || parsed.some((line) => line.amount <= 0)) {
      alert('Enter at least one line item with a description and positive amount.');
      return;
    }
    setBusyAction(true);
    try {
      await api.createInvoice(token, {
        eventId: details?.admin?.show?._id || event.id,
        type: 'custom',
        customLineItems: parsed,
        customTotal: parsed.reduce((sum, item) => sum + item.amount, 0),
      });
      setCustomLines([{ description: '', amount: '' }]);
      setCustomInvoiceOpen(false);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not create custom invoice.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteInvoice(invoiceId: string, label: string) {
    if (!window.confirm(`Delete ${label} permanently?`)) return;
    setBusyAction(true);
    try {
      await api.deleteInvoice(token, invoiceId);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not delete invoice.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleReNotify() {
    if (!event) return;
    if (!window.confirm(`Send a show reminder notification for "${event.title}"?`)) return;
    setBusyAction(true);
    try {
      const res = await api.reNotifyEvent(token, event.id);
      alert(`Sent reminder to ${res.inAppCount} members (${res.notifiedCount} push devices).`);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not send reminder.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteHubEvent() {
    if (!event) return;
    if (!window.confirm(`Delete Hub event "${event.title}"? Linked posts will also be removed.`)) return;
    setBusyAction(true);
    try {
      await api.deleteEvent(token, event.id);
      await onChanged();
      onClose();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not delete event.');
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#313244] bg-[#181825] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between border-b border-[#313244] pb-3">
          <h3 className="text-base font-semibold text-[#cdd6f4]">Show Details</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-[#a6adc8] hover:bg-[#313244]">
            <X size={18} />
          </button>
        </div>

        {loading && !details ? (
          <div className="flex justify-center py-10"><Loader2 className="animate-spin text-[#cba6f7]" /></div>
        ) : error ? (
          <p className="text-sm text-[#f38ba8]">{error}</p>
        ) : details && event ? (
          <div className="space-y-5">
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-[#cdd6f4]">{event.title}</h2>
                <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${staffingBadgeClass(details.roster.going.length, event.capacity)}`}>
                  ({details.roster.going.length}/{event.capacity || 0}) Staff
                </span>
              </div>
              <p className="text-sm text-[#cdd6f4]">
                {torontoDate(event.startsAt, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · {torontoTime(event.startsAt)}–{torontoTime(event.endsAt)}
              </p>
              <p className="mt-1 text-xs text-[#cba6f7]">
                Arrival: {torontoTime(new Date(Date.parse(event.startsAt) - (event.arrivalLeadMinutes ?? 30) * 60_000).toISOString())} ({event.arrivalLeadMinutes ?? 30}m before start)
              </p>
              {event.location ? (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs text-[#cba6f7] hover:underline"
                >
                  <MapPin size={13} /> {event.location}
                </a>
              ) : null}
              {event.description ? <p className="mt-2 whitespace-pre-wrap text-sm text-[#cdd6f4]">{event.description}</p> : null}

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => { void handleRsvp('going'); }}
                  className={`inline-flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold ${isGoing ? 'bg-[#cba6f7] text-[#11111b]' : 'border border-[#313244] bg-[#1e1e2e] text-[#cdd6f4]'}`}
                >
                  <Check size={14} /> Going
                </button>
                <button
                  type="button"
                  onClick={() => { void handleRsvp('no'); }}
                  className={`inline-flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold ${isNo ? 'border border-[#f38ba8]/60 bg-[#f38ba8]/20 text-[#f38ba8]' : 'border border-[#313244] bg-[#1e1e2e] text-[#cdd6f4]'}`}
                >
                  <X size={14} /> Not going
                </button>
              </div>
            </div>

            <div className="grid gap-3 rounded border border-[#313244] bg-[#1e1e2e] p-3 sm:grid-cols-3">
              {[
                { label: 'Going', items: details.roster.going },
                { label: 'Not going', items: details.roster.notGoing },
                { label: 'Pending', items: details.roster.pending },
              ].map((group) => (
                <div key={group.label}>
                  <p className="mb-1.5 text-xs font-semibold text-[#a6adc8]">{group.label} ({group.items.length})</p>
                  <div className="space-y-1">
                    {group.items.length === 0 ? <p className="text-[11px] text-[#a6adc8]/60">None</p> : null}
                    {group.items.map((member, idx) => (
                      member.isRegistered === false ? (
                        <div key={`${member.id}-${idx}`} className="text-xs text-[#a6adc8]/70">{member.displayName || 'N/A'}</div>
                      ) : (
                        <button
                          key={`${member.id}-${idx}`}
                          type="button"
                          onClick={() => onOpenMember(member.id)}
                          className="block text-left text-xs text-[#cdd6f4] hover:text-[#cba6f7]"
                        >
                          {member.displayName}
                        </button>
                      )
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {isAdmin && details.admin ? (
              <div className="space-y-4 border-t border-[#313244] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#cba6f7]">Admin Scheduling & Financials</h4>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busyAction} onClick={() => { void handleReNotify(); }} className="inline-flex items-center gap-1 rounded border border-[#313244] bg-[#1e1e2e] px-2.5 py-1.5 text-xs font-semibold text-[#cdd6f4]">
                      <Bell size={13} /> Re-notify
                    </button>
                    <button type="button" onClick={() => setEditOpen(true)} className="inline-flex items-center gap-1 rounded border border-[#cba6f7]/40 bg-[#313244] px-2.5 py-1.5 text-xs font-semibold text-[#cba6f7]">
                      <Edit2 size={13} /> Edit Show
                    </button>
                    <button type="button" disabled={busyAction} onClick={() => { void handleDeleteHubEvent(); }} className="inline-flex items-center gap-1 rounded border border-[#f38ba8]/40 bg-[#f38ba8]/10 px-2.5 py-1.5 text-xs font-semibold text-[#f38ba8]">
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                </div>

                {details.admin.show ? (
                  <div className="space-y-1 rounded border border-[#313244] bg-[#1e1e2e] p-3 text-xs text-[#cdd6f4]">
                    <p className="font-semibold">
                      Invoice #{String(details.admin.show.eventNumber || 0).padStart(4, '0')} · {details.admin.show.status} · Total Price: ${(details.admin.show.totalPrice || 0).toFixed(2)}
                    </p>
                    {details.admin.show.clientName || details.admin.show.companyName ? (
                      <p>Client: {details.admin.show.clientName} {details.admin.show.companyName ? `(${details.admin.show.companyName})` : ''}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-3">
                      {details.admin.show.clientPhone ? (
                        <a href={`tel:${details.admin.show.clientPhone.replace(/\D/g, '')}`} className="inline-flex items-center gap-1 text-[#cba6f7] hover:underline">
                          <Phone size={12} /> {formatPhone(details.admin.show.clientPhone)}
                        </a>
                      ) : null}
                      {details.admin.show.clientEmail ? (
                        <a href={`mailto:${details.admin.show.clientEmail}`} className="inline-flex items-center gap-1 text-[#cba6f7] hover:underline">
                          <Mail size={12} /> {details.admin.show.clientEmail}
                        </a>
                      ) : null}
                    </div>
                    {details.admin.show.notes ? <p className="text-[#a6adc8]">Notes: {details.admin.show.notes}</p> : null}
                  </div>
                ) : null}

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#cdd6f4]">Invoices ({details.admin.invoices.length})</p>
                    <div className="flex gap-1.5">
                      {(['deposit', 'remaining'] as const).map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          disabled={busyAction}
                          onClick={() => { void handleCreateInvoice(kind); }}
                          className="rounded border border-[#313244] bg-[#1e1e2e] px-2 py-1 text-[11px] font-semibold capitalize text-[#cba6f7] hover:border-[#cba6f7]/50"
                        >
                          + {kind}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={toggleCustomInvoice}
                        className="rounded border border-[#313244] bg-[#1e1e2e] px-2 py-1 text-[11px] font-semibold text-[#cba6f7] hover:border-[#cba6f7]/50"
                      >
                        + custom
                      </button>
                    </div>
                  </div>
                  {customInvoiceOpen ? (
                    <form onSubmit={(e) => { void handleCreateCustomInvoice(e); }} className="space-y-2 rounded border border-[#313244] bg-[#1e1e2e] p-2.5">
                      {customLines.map((line, index) => (
                        <div key={index} className="grid items-center gap-2 sm:grid-cols-[1fr_110px_auto]">
                          <input
                            type="text"
                            required
                            placeholder="Line item description"
                            value={line.description}
                            onChange={(e) => setCustomLines((prev) => prev.map((row, idx) => idx === index ? { ...row, description: e.target.value } : row))}
                            className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-xs text-[#cdd6f4]"
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            placeholder="Amount ($)"
                            value={line.amount}
                            onChange={(e) => setCustomLines((prev) => prev.map((row, idx) => idx === index ? { ...row, amount: e.target.value } : row))}
                            className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-xs text-[#cdd6f4]"
                          />
                          <button
                            type="button"
                            disabled={customLines.length <= 1}
                            onClick={() => setCustomLines((prev) => prev.filter((_, idx) => idx !== index))}
                            className="rounded border border-[#313244] px-2 py-1.5 text-xs text-[#f38ba8] disabled:opacity-40"
                            aria-label="Remove line item"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => setCustomLines((prev) => [...prev, { description: '', amount: '' }])}
                          className="inline-flex items-center gap-1 rounded border border-[#313244] px-2 py-1 text-[11px] font-semibold text-[#cba6f7]"
                        >
                          <Plus size={12} /> Add line item
                        </button>
                        <button type="submit" disabled={busyAction} className="rounded bg-[#cba6f7] px-3 py-1.5 text-xs font-bold text-[#11111b]">Create</button>
                      </div>
                    </form>
                  ) : null}
                  {details.admin.invoices.map((inv) => {
                    const invoiceLabel = `Invoice #${String(details.admin?.show?.eventNumber || 0).padStart(4, '0')} (${inv.shortHash || inv._id.slice(0, 8)})`;
                    return (
                      <div key={inv._id} className="flex items-center justify-between gap-2 rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-xs">
                        <span className="capitalize text-[#cdd6f4]">{invoiceLabel} · {inv.type}</span>
                        <div className="flex items-center gap-3">
                          {inv.hash ? (
                            <a
                              href={`${apiOrigin}/api/v2/invoices/public/${encodeURIComponent(inv.hash)}/view`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#cba6f7] hover:underline"
                            >
                              View <ExternalLink size={12} />
                            </a>
                          ) : null}
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => { void handleDeleteInvoice(inv._id, invoiceLabel); }}
                            className="text-[#f38ba8] disabled:opacity-50"
                            aria-label={`Delete ${invoiceLabel}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#cdd6f4]">Transactions ({details.admin.transactions.length})</p>
                  {details.admin.transactions.map((tx) => (
                    <div key={tx._id} className="flex items-center justify-between rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-xs">
                      <span className="text-[#cdd6f4]">${tx.amount.toFixed(2)} · {tx.intent} ({tx.type}) {tx.notes ? `· ${tx.notes}` : ''}</span>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => { void handleDeleteTransaction(tx._id); }}
                        className="text-[#f38ba8] disabled:opacity-50"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                  <form onSubmit={(e) => { void handleCreateTransaction(e); }} className="grid gap-2 sm:grid-cols-[100px_110px_110px_1fr_auto]">
                    <input type="number" step="0.01" min="0.01" required placeholder="Amount" value={txAmount} onChange={(e) => setTxAmount(e.target.value)} className="rounded border border-[#313244] bg-[#1e1e2e] px-2 py-1.5 text-xs text-[#cdd6f4]" />
                    <select value={txType} onChange={(e) => setTxType(e.target.value)} className="rounded border border-[#313244] bg-[#1e1e2e] px-2 py-1.5 text-xs text-[#cdd6f4]">
                      <option value="e-transfer">e-transfer</option>
                      <option value="cash">cash</option>
                      <option value="cheque">cheque</option>
                      <option value="credit">credit</option>
                    </select>
                    <select value={txIntent} onChange={(e) => setTxIntent(e.target.value)} className="rounded border border-[#313244] bg-[#1e1e2e] px-2 py-1.5 text-xs text-[#cdd6f4]">
                      <option value="payment">payment</option>
                      <option value="tip">tip</option>
                      <option value="fee">fee</option>
                      <option value="reimbursement">reimbursement</option>
                    </select>
                    <input type="text" placeholder="Notes" value={txNotes} onChange={(e) => setTxNotes(e.target.value)} className="rounded border border-[#313244] bg-[#1e1e2e] px-2 py-1.5 text-xs text-[#cdd6f4]" />
                    <button type="submit" disabled={busyAction} className="inline-flex items-center justify-center gap-1 rounded bg-[#313244] px-3 py-1.5 text-xs font-semibold text-[#cba6f7]">
                      <Plus size={13} /> Add
                    </button>
                  </form>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {editOpen && event ? (
          <ShowEditorModal
            mode="edit"
            initialShow={details?.admin?.show || null}
            initialEvent={event}
            allShows={allShows}
            users={users}
            onClose={() => setEditOpen(false)}
            onSave={async ({ showPatch, hubStatus, hubDescription }) => {
              if (details?.admin?.show) {
                await api.updateShow(token, details.admin.show._id, showPatch);
                await api.updateEvent(token, event.id, { status: hubStatus, description: hubDescription });
              } else {
                const createdShow = await api.createShow(token, showPatch);
                await api.updateEvent(token, event.id, {
                  sourceShowId: createdShow.show._id,
                  status: hubStatus,
                  description: hubDescription,
                  preserveResponses: true,
                });
              }
              await Promise.all([load(), onChanged()]);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
