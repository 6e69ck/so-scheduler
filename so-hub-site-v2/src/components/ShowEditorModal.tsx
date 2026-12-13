import { useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, Loader2, Plus, Trash2, X } from 'lucide-react';
import type { Event, RosterMember, Show } from '../lib/types';

function SectionToggle({ title, open, onToggle }: { title: string; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center justify-between rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-xs font-semibold text-[#cdd6f4]"
    >
      <span>{title}</span>
      {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
    </button>
  );
}

export function ShowEditorModal({
  mode,
  initialShow,
  initialEvent,
  allShows,
  users,
  onClose,
  onSave,
}: {
  mode: 'create' | 'edit';
  initialShow?: Show | null;
  initialEvent?: Event | null;
  allShows: Show[];
  users: RosterMember[];
  onClose: () => void;
  onSave: (payload: {
    showPatch: Partial<Show>;
    hubStatus: 'draft' | 'published';
    hubDescription: string;
  }) => Promise<void>;
}) {
  const defaultDate = initialShow?.date
    ? String(initialShow.date).slice(0, 10)
    : initialEvent?.startsAt
      ? initialEvent.startsAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  const [showTitle, setShowTitle] = useState(initialShow?.show || initialEvent?.title || '');
  const [date, setDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(initialShow?.endDate ? String(initialShow.endDate).slice(0, 10) : '');
  const [startTime, setStartTime] = useState(initialShow?.startTime || '18:00');
  const [endTime, setEndTime] = useState(initialShow?.endTime || '19:00');
  const [arrivalLead, setArrivalLead] = useState(
    initialShow?.arrivalLeadMinutes !== undefined && initialShow?.arrivalLeadMinutes !== null
      ? String(initialShow.arrivalLeadMinutes)
      : initialEvent?.arrivalLeadMinutes !== undefined && initialEvent?.arrivalLeadMinutes !== null
        ? String(initialEvent.arrivalLeadMinutes)
        : '',
  );
  const [location, setLocation] = useState(initialShow?.location || initialEvent?.location || '');
  const [status, setStatus] = useState<Show['status']>(initialShow?.status || 'None');
  const [hubStatus, setHubStatus] = useState<'draft' | 'published'>(
    initialEvent?.status === 'published' || initialShow?.isPublished ? 'published' : 'draft',
  );
  const [hubDescription, setHubDescription] = useState(initialEvent?.description || '');
  const [linkedId, setLinkedId] = useState(initialShow?.linkedId || '');
  const [neededPeople, setNeededPeople] = useState(String(initialShow?.neededPeople ?? initialEvent?.capacity ?? 0));
  const [staffText, setStaffText] = useState((initialShow?.staff || []).join(', '));
  const [gearText, setGearText] = useState((initialShow?.gear || []).join(', '));
  const [notes, setNotes] = useState(initialShow?.notes || '');

  const parentShow = linkedId ? allShows.find((s) => s._id === linkedId) : undefined;
  const [clientName, setClientName] = useState(initialShow?.clientName || '');
  const [companyName, setCompanyName] = useState(initialShow?.companyName || '');
  const [clientPhone, setClientPhone] = useState(initialShow?.clientPhone || '');
  const [clientEmail, setClientEmail] = useState(initialShow?.clientEmail || '');
  const [salesAssoc, setSalesAssoc] = useState(initialShow?.salesAssoc || '');
  const [billingName, setBillingName] = useState(initialShow?.billingName || '');
  const [billingAddress, setBillingAddress] = useState(initialShow?.billingAddress || '');
  const [billingPhone, setBillingPhone] = useState(initialShow?.billingPhone || '');
  const [totalPrice, setTotalPrice] = useState(String(initialShow?.totalPrice ?? 0));
  const [surcharges, setSurcharges] = useState<{ name: string; value: string }[]>(initialShow?.surcharges || []);

  const [openDate, setOpenDate] = useState(true);
  const [openStaff, setOpenStaff] = useState(false);
  const [openClient, setOpenClient] = useState(false);
  const [openBilling, setOpenBilling] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const topLevelParents = allShows.filter((s) => !s.linkedId && s._id !== initialShow?._id);

  function addStaffMember(name: string) {
    const current = staffText.split(',').map((s) => s.trim()).filter(Boolean);
    if (!current.includes(name)) {
      setStaffText([...current, name].join(', '));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!showTitle.trim() || !date || !startTime || !endTime) {
      setError('Show title, date, start time, and end time are required.');
      return;
    }
    const leadVal = arrivalLead.trim() === '' ? null : Number(arrivalLead);
    if (leadVal !== null && (!Number.isInteger(leadVal) || leadVal < 0 || leadVal > 1440)) {
      setError('Arrival lead must be a whole number between 0 and 1440 minutes.');
      return;
    }

    setBusy(true);
    try {
      const showPatch: Partial<Show> = {
        show: showTitle.trim(),
        date,
        endDate: endDate.trim() ? endDate.trim() : null,
        startTime,
        endTime,
        arrivalLeadMinutes: leadVal,
        location: location.trim(),
        status,
        isPublished: hubStatus === 'published',
        neededPeople: Math.max(0, Number(neededPeople) || 0),
        staff: staffText.split(',').map((s) => s.trim()).filter(Boolean),
        gear: gearText.split(',').map((s) => s.trim()).filter(Boolean),
        notes: notes.trim(),
        linkedId: linkedId || null,
        clientName: parentShow ? parentShow.clientName : clientName.trim(),
        companyName: parentShow ? parentShow.companyName : companyName.trim(),
        clientPhone: parentShow ? parentShow.clientPhone : clientPhone.trim(),
        clientEmail: parentShow ? parentShow.clientEmail : clientEmail.trim(),
        salesAssoc: parentShow ? parentShow.salesAssoc : salesAssoc.trim(),
        billingName: parentShow ? parentShow.billingName : billingName.trim(),
        billingAddress: parentShow ? parentShow.billingAddress : billingAddress.trim(),
        billingPhone: parentShow ? parentShow.billingPhone : billingPhone.trim(),
        totalPrice: parentShow ? parentShow.totalPrice : Number(totalPrice) || 0,
        surcharges: parentShow ? parentShow.surcharges : surcharges.filter((s) => s.name.trim()),
      };
      await onSave({ showPatch, hubStatus, hubDescription: hubDescription.trim() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save show.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#313244] bg-[#181825] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between border-b border-[#313244] pb-3">
          <h3 className="text-base font-semibold text-[#cdd6f4]">{mode === 'create' ? 'New Show' : 'Edit Show'}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-[#a6adc8] hover:bg-[#313244]">
            <X size={18} />
          </button>
        </div>

        {error ? <div className="mb-3 rounded border border-[#f38ba8]/40 bg-[#f38ba8]/10 p-2.5 text-xs text-[#f38ba8]">{error}</div> : null}

        <form onSubmit={(e) => { void handleSubmit(e); }} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-[#a6adc8]">Linked Parent Show (optional)</label>
            <select
              value={linkedId}
              onChange={(e) => setLinkedId(e.target.value)}
              className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]"
            >
              <option value="">Standalone / Top-level show</option>
              {topLevelParents.map((s) => (
                <option key={s._id} value={s._id}>
                  #{String(s.eventNumber || 0).padStart(4, '0')} · {s.show} ({String(s.date).slice(0, 10)})
                </option>
              ))}
            </select>
            {parentShow ? <p className="mt-1 text-[11px] text-[#cba6f7]">Billing, client contact, and pricing are inherited from parent show.</p> : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[#a6adc8]">Show Title</label>
              <input type="text" required value={showTitle} onChange={(e) => setShowTitle(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#a6adc8]">Location</label>
              <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[#a6adc8]">Scheduling Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as Show['status'])} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]">
                <option value="None">None</option>
                <option value="Planning">Planning</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#a6adc8]">Hub Visibility</label>
              <select value={hubStatus} onChange={(e) => setHubStatus(e.target.value as 'draft' | 'published')} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]">
                <option value="published">Published (team visible)</option>
                <option value="draft">Draft (admins only)</option>
              </select>
            </div>
          </div>

          <SectionToggle title="Date & Time" open={openDate} onToggle={() => setOpenDate(!openDate)} />
          {openDate ? (
            <div className="grid gap-3 rounded border border-[#313244] bg-[#1e1e2e] p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-[#a6adc8]">Date</label>
                <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#a6adc8]">End Date (multi-day optional)</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#a6adc8]">Start Time (Toronto)</label>
                <input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#a6adc8]">End Time (Toronto)</label>
                <input type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#a6adc8]">Arrival Lead Override (minutes; blank = default 30m)</label>
                <input type="number" min={0} max={1440} value={arrivalLead} onChange={(e) => setArrivalLead(e.target.value)} placeholder="30" className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
              </div>
            </div>
          ) : null}

          <SectionToggle title="Staffing, Gear & Notes" open={openStaff} onToggle={() => setOpenStaff(!openStaff)} />
          {openStaff ? (
            <div className="space-y-3 rounded border border-[#313244] bg-[#1e1e2e] p-3">
              <div>
                <label className="mb-1 block text-[11px] text-[#a6adc8]">Needed People</label>
                <input type="number" min={0} value={neededPeople} onChange={(e) => setNeededPeople(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#a6adc8]">Assigned Staff (comma-separated names)</label>
                <input type="text" value={staffText} onChange={(e) => setStaffText(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {users.slice(0, 12).map((u) => (
                    <button key={u.id} type="button" onClick={() => addStaffMember(u.displayName)} className="rounded border border-[#313244] bg-[#181825] px-2 py-0.5 text-[11px] text-[#a6adc8] hover:text-[#cba6f7]">
                      + {u.displayName}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#a6adc8]">Gear (comma-separated)</label>
                <input type="text" value={gearText} onChange={(e) => setGearText(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#a6adc8]">Public Hub Description</label>
                <textarea rows={2} value={hubDescription} onChange={(e) => setHubDescription(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#a6adc8]">Private Admin Notes</label>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
              </div>
            </div>
          ) : null}

          <SectionToggle title="Client Contact" open={openClient} onToggle={() => setOpenClient(!openClient)} />
          {openClient ? (
            <div className="grid gap-2.5 rounded border border-[#313244] bg-[#1e1e2e] p-3 sm:grid-cols-2">
              <input disabled={!!parentShow} placeholder="Client Name" value={parentShow ? parentShow.clientName : clientName} onChange={(e) => setClientName(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4] disabled:opacity-50" />
              <input disabled={!!parentShow} placeholder="Company Name" value={parentShow ? parentShow.companyName : companyName} onChange={(e) => setCompanyName(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4] disabled:opacity-50" />
              <input disabled={!!parentShow} placeholder="Client Phone" value={parentShow ? parentShow.clientPhone : clientPhone} onChange={(e) => setClientPhone(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4] disabled:opacity-50" />
              <input disabled={!!parentShow} placeholder="Client Email" value={parentShow ? parentShow.clientEmail : clientEmail} onChange={(e) => setClientEmail(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4] disabled:opacity-50" />
              <input disabled={!!parentShow} placeholder="Sales Associate" value={parentShow ? parentShow.salesAssoc : salesAssoc} onChange={(e) => setSalesAssoc(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4] disabled:opacity-50 sm:col-span-2" />
            </div>
          ) : null}

          <SectionToggle title="Billing & Price" open={openBilling} onToggle={() => setOpenBilling(!openBilling)} />
          {openBilling ? (
            <div className="space-y-2.5 rounded border border-[#313244] bg-[#1e1e2e] p-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input disabled={!!parentShow} placeholder="Billing Name" value={parentShow ? parentShow.billingName : billingName} onChange={(e) => setBillingName(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4] disabled:opacity-50" />
                <input disabled={!!parentShow} placeholder="Billing Phone" value={parentShow ? parentShow.billingPhone : billingPhone} onChange={(e) => setBillingPhone(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4] disabled:opacity-50" />
                <input disabled={!!parentShow} placeholder="Billing Address" value={parentShow ? parentShow.billingAddress : billingAddress} onChange={(e) => setBillingAddress(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4] disabled:opacity-50 sm:col-span-2" />
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] text-[#a6adc8]">Total Price ($)</label>
                  <input disabled={!!parentShow} type="number" min={0} step="0.01" value={parentShow ? parentShow.totalPrice : totalPrice} onChange={(e) => setTotalPrice(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4] disabled:opacity-50" />
                </div>
              </div>
              {!parentShow ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#a6adc8]">Surcharges</span>
                    <button type="button" onClick={() => setSurcharges((prev) => [...prev, { name: '', value: '' }])} className="inline-flex items-center gap-1 text-[11px] text-[#cba6f7]">
                      <Plus size={12} /> Add surcharge
                    </button>
                  </div>
                  {surcharges.map((s, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input placeholder="Name" value={s.name} onChange={(e) => setSurcharges((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))} className="flex-1 rounded border border-[#313244] bg-[#181825] px-2 py-1 text-xs text-[#cdd6f4]" />
                      <input placeholder="e.g. 15% or 100" value={s.value} onChange={(e) => setSurcharges((prev) => prev.map((it, i) => (i === idx ? { ...it, value: e.target.value } : it)))} className="w-28 rounded border border-[#313244] bg-[#181825] px-2 py-1 text-xs text-[#cdd6f4]" />
                      <button type="button" onClick={() => setSurcharges((prev) => prev.filter((_, i) => i !== idx))} className="text-[#f38ba8]"><Trash2 size={14} /></button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded border border-[#313244] px-4 py-2 text-xs font-semibold text-[#a6adc8]">Cancel</button>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded bg-[#cba6f7] px-5 py-2 text-xs font-bold text-[#11111b] disabled:opacity-50">
              {busy ? <Loader2 size={14} className="animate-spin" /> : null}
              {mode === 'create' ? 'Create Show' : 'Save Show'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
