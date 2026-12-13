import { useState, type FormEvent } from 'react';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import { torontoWallClockToIso } from '../lib/format';
import type { Event, Post, PostAttachment } from '../lib/types';

export function PostEditorModal({
  mode,
  initialPost,
  events,
  onClose,
  onSave,
}: {
  mode: 'create' | 'edit';
  initialPost?: Post | null;
  events: Event[];
  onClose: () => void;
  onSave: (payload: {
    type: 'info' | 'event';
    title: string;
    description: string;
    body: string;
    attachments: PostAttachment[];
    eventId?: string;
    event?: { startsAt: string; endsAt: string; location: string; capacity?: number | null; arrivalLeadMinutes?: number | null };
  }) => Promise<void>;
}) {
  const [type, setType] = useState<'info' | 'event'>(initialPost?.type || 'info');
  const [title, setTitle] = useState(initialPost?.title || '');
  const [description, setDescription] = useState(initialPost?.description || '');
  const [body, setBody] = useState(initialPost?.body || '');
  const [attachments, setAttachments] = useState<PostAttachment[]>(initialPost?.attachments || []);
  const [eventMode, setEventMode] = useState<'existing' | 'new'>('existing');
  const [eventId, setEventId] = useState(initialPost?.eventId || '');
  const [eventDate, setEventDate] = useState('');
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('20:00');
  const [location, setLocation] = useState('');
  const [capacity, setCapacity] = useState('');
  const [arrivalLead, setArrivalLead] = useState('30');
  const [attType, setAttType] = useState<'link' | 'image' | 'video'>('link');
  const [attUrl, setAttUrl] = useState('');
  const [attTitle, setAttTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const publishedEvents = events.filter((ev) => ev.status === 'published');

  function addAttachment() {
    const url = attUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url) && !url.startsWith('r2://')) {
      setError('Attachment URL must start with https:// or http://.');
      return;
    }
    setError('');
    setAttachments((prev) => [...prev, { type: attType, url, ...(attTitle.trim() ? { title: attTitle.trim() } : {}) }]);
    setAttUrl('');
    setAttTitle('');
  }

  function insertMarkdown(snippet: string) {
    setBody((prev) => (prev ? `${prev}${prev.endsWith('\n') ? '' : '\n'}${snippet}` : snippet));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!title.trim() || !body.trim()) {
      setError('Title and body are required.');
      return;
    }
    let eventPayload: { startsAt: string; endsAt: string; location: string; capacity?: number | null; arrivalLeadMinutes?: number | null } | undefined;
    if (mode === 'create' && type === 'event' && eventMode === 'new') {
      if (!eventDate || !startTime || !endTime) {
        setError('Date, start time, and end time are required for a new event.');
        return;
      }
      const startsAt = torontoWallClockToIso(eventDate, startTime);
      const endsAt = torontoWallClockToIso(eventDate, endTime);
      if (Date.parse(endsAt) <= Date.parse(startsAt)) {
        setError('End time must be after start time.');
        return;
      }
      eventPayload = {
        startsAt,
        endsAt,
        location: location.trim(),
        capacity: capacity.trim() ? Number(capacity) : null,
        arrivalLeadMinutes: arrivalLead.trim() === '' ? null : Number(arrivalLead),
      };
    }

    setBusy(true);
    try {
      await onSave({
        type,
        title: title.trim(),
        description: description.trim(),
        body: body.trim(),
        attachments,
        ...(mode === 'create' && type === 'event' && eventMode === 'existing' && eventId ? { eventId } : {}),
        ...(eventPayload ? { event: eventPayload } : {}),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save post.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#313244] bg-[#181825] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between border-b border-[#313244] pb-3">
          <h3 className="text-base font-semibold text-[#cdd6f4]">{mode === 'create' ? 'New Post' : 'Edit Post'}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-[#a6adc8] hover:bg-[#313244]">
            <X size={18} />
          </button>
        </div>

        {error ? <div className="mb-3 rounded border border-[#f38ba8]/40 bg-[#f38ba8]/10 p-2.5 text-xs text-[#f38ba8]">{error}</div> : null}

        <form onSubmit={(e) => { void handleSubmit(e); }} className="space-y-4">
          {mode === 'create' ? (
            <div className="grid grid-cols-2 gap-2 rounded bg-[#1e1e2e] p-1">
              {(['info', 'event'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setType(kind)}
                  className={`rounded py-1.5 text-xs font-semibold capitalize ${type === kind ? 'bg-[#313244] text-[#cba6f7]' : 'text-[#a6adc8]'}`}
                >
                  {kind} post
                </button>
              ))}
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs text-[#a6adc8]">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#a6adc8]">Short preview (optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
            />
          </div>

          {mode === 'create' && type === 'event' ? (
            <div className="space-y-3 rounded border border-[#313244] bg-[#1e1e2e] p-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEventMode('existing')}
                  className={`rounded px-3 py-1 text-xs font-semibold ${eventMode === 'existing' ? 'bg-[#313244] text-[#cba6f7]' : 'text-[#a6adc8]'}`}
                >
                  Link existing show
                </button>
                <button
                  type="button"
                  onClick={() => setEventMode('new')}
                  className={`rounded px-3 py-1 text-xs font-semibold ${eventMode === 'new' ? 'bg-[#313244] text-[#cba6f7]' : 'text-[#a6adc8]'}`}
                >
                  Create standalone event
                </button>
              </div>
              {eventMode === 'existing' ? (
                <select
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  required
                  className="w-full rounded border border-[#313244] bg-[#181825] px-3 py-2 text-sm text-[#cdd6f4]"
                >
                  <option value="">Select a published show…</option>
                  {publishedEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.title} ({ev.startsAt.slice(0, 10)})</option>
                  ))}
                </select>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a6adc8]">Date</label>
                    <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a6adc8]">Location</label>
                    <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a6adc8]">Start time (Toronto)</label>
                    <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a6adc8]">End time (Toronto)</label>
                    <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a6adc8]">Staffing target (optional)</label>
                    <input type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#a6adc8]">Arrival lead (mins)</label>
                    <input type="number" min={0} max={1440} value={arrivalLead} onChange={(e) => setArrivalLead(e.target.value)} className="w-full rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-sm text-[#cdd6f4]" />
                  </div>
                </div>
              )}
            </div>
          ) : null}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs text-[#a6adc8]">Body (Markdown & @mentions supported)</label>
              <div className="flex gap-1.5 text-[11px]">
                <button type="button" onClick={() => insertMarkdown('**bold**')} className="rounded border border-[#313244] px-2 py-0.5 text-[#a6adc8] hover:text-[#cdd6f4]">B</button>
                <button type="button" onClick={() => insertMarkdown('*italic*')} className="rounded border border-[#313244] px-2 py-0.5 text-[#a6adc8] hover:text-[#cdd6f4]">I</button>
                <button type="button" onClick={() => insertMarkdown('## Heading')} className="rounded border border-[#313244] px-2 py-0.5 text-[#a6adc8] hover:text-[#cdd6f4]">H2</button>
                <button type="button" onClick={() => insertMarkdown('- Item')} className="rounded border border-[#313244] px-2 py-0.5 text-[#a6adc8] hover:text-[#cdd6f4]">List</button>
                <button type="button" onClick={() => insertMarkdown('@everyone ')} className="rounded border border-[#313244] px-2 py-0.5 text-[#cba6f7]">@everyone</button>
              </div>
            </div>
            <textarea
              required
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
            />
          </div>

          <div className="space-y-2 rounded border border-[#313244] bg-[#1e1e2e] p-3">
            <p className="text-xs font-semibold text-[#a6adc8]">Attachments</p>
            {attachments.map((att, i) => (
              <div key={`${att.url}-${i}`} className="flex items-center justify-between gap-2 rounded bg-[#181825] px-2.5 py-1.5 text-xs">
                <span className="truncate text-[#cdd6f4]">[{att.type}] {att.title || att.url}</span>
                <button type="button" onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))} className="text-[#f38ba8]">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <div className="grid gap-2 sm:grid-cols-[100px_1fr_1fr_auto]">
              <select value={attType} onChange={(e) => setAttType(e.target.value as 'link' | 'image' | 'video')} className="rounded border border-[#313244] bg-[#181825] px-2 py-1.5 text-xs text-[#cdd6f4]">
                <option value="link">Link</option>
                <option value="image">Image</option>
                <option value="video">Video</option>
              </select>
              <input type="text" placeholder="URL (https://...)" value={attUrl} onChange={(e) => setAttUrl(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-xs text-[#cdd6f4]" />
              <input type="text" placeholder="Title (optional)" value={attTitle} onChange={(e) => setAttTitle(e.target.value)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-xs text-[#cdd6f4]" />
              <button type="button" onClick={addAttachment} className="inline-flex items-center justify-center gap-1 rounded bg-[#313244] px-3 py-1.5 text-xs font-semibold text-[#cba6f7]">
                <Plus size={14} /> Add
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded border border-[#313244] px-4 py-2 text-xs font-semibold text-[#a6adc8]">Cancel</button>
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded bg-[#cba6f7] px-5 py-2 text-xs font-bold text-[#11111b] disabled:opacity-50">
              {busy ? <Loader2 size={14} className="animate-spin" /> : null}
              {mode === 'create' ? 'Publish Post' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
