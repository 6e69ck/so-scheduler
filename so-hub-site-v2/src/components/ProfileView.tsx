import { useState, type ChangeEvent, type FormEvent } from 'react';
import { ChevronRight, Loader2, LogOut, Settings } from 'lucide-react';
import type { User } from '../lib/types';

async function resizeImageToSquareJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = Math.floor((bitmap.width - side) / 2);
  const sy = Math.floor((bitmap.height - side) / 2);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, 512, 512);
  bitmap.close();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
  if (dataUrl.length > 900_000) {
    throw new Error('Image is too large after compression.');
  }
  return dataUrl;
}

export function ProfileView({
  currentUser,
  onSaveProfile,
  onOpenSettings,
  onLogout,
}: {
  currentUser: User;
  onSaveProfile: (patch: Partial<Pick<User, 'displayName' | 'fullName' | 'description' | 'birthdate' | 'gender' | 'phone' | 'pfp'>>) => Promise<void>;
  onOpenSettings: () => void;
  onLogout: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [description, setDescription] = useState(currentUser.description || '');
  const [birthdate, setBirthdate] = useState(currentUser.birthdate || '');
  const [gender, setGender] = useState(currentUser.gender || '');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [pfp, setPfp] = useState(currentUser.pfp || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handlePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      setPfp(await resizeImageToSquareJpeg(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        fullName: fullName.trim(),
        description: description.trim(),
        birthdate: birthdate || null,
        gender: gender || null,
        phone: phone.trim() || null,
        pfp: pfp || null,
      });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-[#f5f4ed]">Profile</h2>
        <button
          type="button"
          onClick={() => { setEditing(!editing); setError(''); }}
          className="text-xs font-semibold text-[#55d6a2]"
        >
          {editing ? 'Cancel' : 'Edit'}
        </button>
      </div>

      {error ? <div className="rounded border border-rose-400/40 bg-rose-950/40 p-2.5 text-xs text-rose-200">{error}</div> : null}

      {editing ? (
        <form onSubmit={(e) => { void handleSubmit(e); }} className="space-y-3 rounded-md border border-white/10 bg-[#112320] p-4">
          <div className="flex items-center gap-4">
            {pfp ? (
              <img src={pfp} alt={displayName} className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#1a332e] text-xl font-bold text-[#55d6a2]">
                {displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="space-y-1.5">
              <label className="inline-block cursor-pointer rounded bg-[#1a332e] px-3 py-1.5 text-xs font-semibold text-[#55d6a2]">
                Choose photo
                <input type="file" accept="image/*" onChange={(e) => { void handlePhoto(e); }} className="hidden" />
              </label>
              {pfp ? (
                <button type="button" onClick={() => setPfp('')} className="block text-xs text-rose-300">Remove photo</button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[#9eafac]">Display name</label>
              <input type="text" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full rounded border border-white/15 bg-[#0b1716] px-3 py-2 text-sm text-[#f5f4ed]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#9eafac]">Full name</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded border border-white/15 bg-[#0b1716] px-3 py-2 text-sm text-[#f5f4ed]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#9eafac]">Birthdate</label>
              <input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} className="w-full rounded border border-white/15 bg-[#0b1716] px-3 py-2 text-sm text-[#f5f4ed]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#9eafac]">Gender</label>
              <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full rounded border border-white/15 bg-[#0b1716] px-3 py-2 text-sm text-[#f5f4ed]">
                <option value="">Not set</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-[#9eafac]">Phone</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded border border-white/15 bg-[#0b1716] px-3 py-2 text-sm text-[#f5f4ed]" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-[#9eafac]">Bio / Description</label>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded border border-white/15 bg-[#0b1716] px-3 py-2 text-sm text-[#f5f4ed]" />
            </div>
          </div>

          <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded bg-[#55d6a2] px-5 py-2 text-xs font-bold text-[#092017] disabled:opacity-50">
            {busy ? <Loader2 size={14} className="animate-spin" /> : null} Save Profile
          </button>
        </form>
      ) : (
        <div className="rounded-md border border-white/10 bg-[#112320] p-4 space-y-3">
          <div className="flex items-center gap-3.5">
            {currentUser.pfp ? (
              <img src={currentUser.pfp} alt={currentUser.displayName} className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#1a332e] text-xl font-bold text-[#55d6a2]">
                {currentUser.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-lg font-semibold text-[#f5f4ed]">{currentUser.displayName}</p>
              <p className="text-xs text-[#9eafac]">{currentUser.fullName} · {currentUser.role === 'admin' ? 'Admin' : 'Member'}</p>
            </div>
          </div>
          {currentUser.description ? <p className="text-sm text-[#dce6e0]">{currentUser.description}</p> : null}
          <dl className="divide-y divide-white/10 text-xs">
            <div className="flex justify-between py-2"><dt className="text-[#9eafac]">Member ID</dt><dd className="text-[#f5f4ed]">{currentUser.id}</dd></div>
            {currentUser.email ? <div className="flex justify-between py-2"><dt className="text-[#9eafac]">Email</dt><dd className="text-[#f5f4ed]">{currentUser.email}</dd></div> : null}
            {currentUser.gender ? <div className="flex justify-between py-2"><dt className="text-[#9eafac]">Gender</dt><dd className="text-[#f5f4ed]">{currentUser.gender}</dd></div> : null}
            {currentUser.birthdate ? <div className="flex justify-between py-2"><dt className="text-[#9eafac]">Date of birth</dt><dd className="text-[#f5f4ed]">{currentUser.birthdate}</dd></div> : null}
            {currentUser.phone ? <div className="flex justify-between py-2"><dt className="text-[#9eafac]">Phone</dt><dd className="text-[#f5f4ed]">{currentUser.phone}</dd></div> : null}
          </dl>
        </div>
      )}

      {!editing && currentUser.role === 'admin' ? (
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center justify-between rounded-md border border-white/10 bg-[#112320] p-3.5 text-left hover:border-[#55d6a2]/40"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1a332e] text-[#55d6a2]">
              <Settings size={17} />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#f5f4ed]">Hub Settings</p>
              <p className="text-xs text-[#9eafac]">AI & MCP Connectors (OAuth 2.1 & Tokens)</p>
            </div>
          </div>
          <ChevronRight size={17} className="text-[#9eafac]" />
        </button>
      ) : null}

      <button
        type="button"
        onClick={onLogout}
        className="flex w-full items-center justify-center gap-2 rounded-md border border-rose-400/50 bg-[#1a332e]/40 py-2.5 text-sm font-semibold text-rose-200 hover:bg-rose-950/40"
      >
        <LogOut size={16} /> Sign Out
      </button>
    </div>
  );
}
