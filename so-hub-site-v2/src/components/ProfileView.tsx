import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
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

  const resetForm = () => {
    setDisplayName(currentUser.displayName);
    setFullName(currentUser.fullName);
    setDescription(currentUser.description || '');
    setBirthdate(currentUser.birthdate || '');
    setGender(currentUser.gender || '');
    setPhone(currentUser.phone || '');
    setPfp(currentUser.pfp || '');
    setError('');
  };

  useEffect(() => {
    resetForm();
  }, [currentUser]);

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
        <h2 className="text-base font-semibold text-[#cdd6f4]">Profile</h2>
        <button
          type="button"
          onClick={() => {
            if (editing) resetForm();
            setEditing(!editing);
          }}
          className="text-xs font-semibold text-[#cba6f7]"
        >
          {editing ? 'Cancel' : 'Edit'}
        </button>
      </div>

      {error ? <div className="rounded border border-[#f38ba8]/40 bg-[#f38ba8]/10 p-2.5 text-xs text-[#f38ba8]">{error}</div> : null}

      {editing ? (
        <form onSubmit={(e) => { void handleSubmit(e); }} className="space-y-3 rounded-md border border-[#313244] bg-[#181825] p-4">
          <div className="flex items-center gap-4">
            {pfp ? (
              <img src={pfp} alt={displayName} className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#313244] text-xl font-bold text-[#cba6f7]">
                {displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="space-y-1.5">
              <label className="inline-block cursor-pointer rounded bg-[#313244] px-3 py-1.5 text-xs font-semibold text-[#cba6f7]">
                Choose photo
                <input type="file" accept="image/*" onChange={(e) => { void handlePhoto(e); }} className="hidden" />
              </label>
              {pfp ? (
                <button type="button" onClick={() => setPfp('')} className="block text-xs text-[#f38ba8]">Remove photo</button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[#a6adc8]">Display name</label>
              <input type="text" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#a6adc8]">Full name</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#a6adc8]">Birthdate</label>
              <input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#a6adc8]">Gender</label>
              <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]">
                <option value="">Not set</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-[#a6adc8]">Phone</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-[#a6adc8]">Bio / Description</label>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]" />
            </div>
          </div>

          <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded bg-[#cba6f7] px-5 py-2 text-xs font-bold text-[#11111b] disabled:opacity-50">
            {busy ? <Loader2 size={14} className="animate-spin" /> : null} Save Profile
          </button>
        </form>
      ) : (
        <div className="space-y-3 rounded-md border border-[#313244] bg-[#181825] p-4">
          <div className="flex items-center gap-3.5">
            {currentUser.pfp ? (
              <img src={currentUser.pfp} alt={currentUser.displayName} className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#313244] text-xl font-bold text-[#cba6f7]">
                {currentUser.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-lg font-semibold text-[#cdd6f4]">{currentUser.displayName}</p>
              <p className="text-xs text-[#a6adc8]">{currentUser.fullName} · {currentUser.role === 'admin' ? 'Admin' : 'Member'}</p>
            </div>
          </div>
          {currentUser.description ? <p className="text-sm text-[#cdd6f4]">{currentUser.description}</p> : null}
          <dl className="divide-y divide-[#313244] text-xs">
            <div className="flex justify-between py-2"><dt className="text-[#a6adc8]">Member ID</dt><dd className="text-[#cdd6f4]">{currentUser.id}</dd></div>
            {currentUser.email ? <div className="flex justify-between py-2"><dt className="text-[#a6adc8]">Email</dt><dd className="text-[#cdd6f4]">{currentUser.email}</dd></div> : null}
            {currentUser.gender ? <div className="flex justify-between py-2"><dt className="text-[#a6adc8]">Gender</dt><dd className="text-[#cdd6f4]">{currentUser.gender}</dd></div> : null}
            {currentUser.birthdate ? <div className="flex justify-between py-2"><dt className="text-[#a6adc8]">Date of birth</dt><dd className="text-[#cdd6f4]">{currentUser.birthdate}</dd></div> : null}
            {currentUser.phone ? <div className="flex justify-between py-2"><dt className="text-[#a6adc8]">Phone</dt><dd className="text-[#cdd6f4]">{currentUser.phone}</dd></div> : null}
          </dl>
        </div>
      )}

      {!editing && currentUser.role === 'admin' ? (
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center justify-between rounded-md border border-[#313244] bg-[#181825] p-3.5 text-left hover:border-[#cba6f7]/50"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#313244] text-[#cba6f7]">
              <Settings size={17} />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#cdd6f4]">Hub Settings</p>
              <p className="text-xs text-[#a6adc8]">AI & MCP Connectors (OAuth 2.1 & Tokens)</p>
            </div>
          </div>
          <ChevronRight size={17} className="text-[#a6adc8]" />
        </button>
      ) : null}

      <button
        type="button"
        onClick={onLogout}
        className="flex w-full items-center justify-center gap-2 rounded-md border border-[#f38ba8]/50 bg-[#313244] py-2.5 text-sm font-semibold text-[#f38ba8] hover:opacity-90"
      >
        <LogOut size={16} /> Sign Out
      </button>
    </div>
  );
}
