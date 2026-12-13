import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Settings, X } from 'lucide-react';
import type { HubApiClient } from '../lib/api';
import type { User } from '../lib/types';

function canonicalStatus(status: User['status']): 'active' | 'inactive' | 'suspended' {
  if (status === 'approved') return 'active';
  if (status === 'pending') return 'inactive';
  if (status === 'rejected') return 'suspended';
  return status;
}

export function ManagementView({
  currentUser,
  token,
  api,
  onOpenSettings,
}: {
  currentUser: User;
  token: string;
  api: HubApiClient;
  onOpenSettings: () => void;
}) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [legacyExpanded, setLegacyExpanded] = useState(false);
  const [selected, setSelected] = useState<User | null>(null);
  const [form, setForm] = useState<Partial<User>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (currentUser.role !== 'admin') return;
    setLoading(true);
    try {
      const res = await api.managementUsers(token);
      setUsers(res.users);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not load users.');
    } finally {
      setLoading(false);
    }
  }, [currentUser.role, api, token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (currentUser.role !== 'admin') {
    return <p className="text-sm text-[#a6adc8]">Administrator access is required.</p>;
  }

  function openUser(user: User) {
    setSelected(user);
    setForm({
      email: user.email || '',
      username: user.username || '',
      displayName: user.displayName || '',
      fullName: user.fullName || '',
      birthdate: user.birthdate || '',
      gender: user.gender || '',
      phone: user.phone || '',
      description: user.description || '',
      status: canonicalStatus(user.status),
      role: user.role,
    });
  }

  async function saveDetails() {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await api.updateManagedUser(token, selected.id, {
        email: form.email,
        username: form.username,
        displayName: form.displayName,
        fullName: form.fullName,
        birthdate: form.birthdate || null,
        gender: form.gender || null,
        phone: form.phone || null,
        description: form.description || '',
      });
      setUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
      if (form.role !== selected.role || form.status !== canonicalStatus(selected.status)) {
        setSelected(res.user);
        alert('Details saved. Save access changes separately below.');
      } else {
        setSelected(null);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not save user details.');
    } finally {
      setSaving(false);
    }
  }

  async function saveAccess() {
    if (!selected) return;
    const prevStatus = canonicalStatus(selected.status);
    if (form.role === selected.role && form.status === prevStatus) return;
    if (!window.confirm('Save account access changes?')) return;
    setSaving(true);
    try {
      const res = await api.updateManagedAccess(token, selected.id, {
        role: form.role || selected.role,
        status: (form.status as string) || prevStatus,
        expectedRole: selected.role,
        expectedStatus: selected.status,
      });
      setUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
      setSelected(res.user);
      setForm((prev) => ({ ...prev, role: res.user.role, status: canonicalStatus(res.user.status) }));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not update access.');
    } finally {
      setSaving(false);
    }
  }

  const userRow = (user: User) => (
    <button
      key={user.id}
      type="button"
      onClick={() => openUser(user)}
      className="flex w-full items-center justify-between border-b border-[#313244] py-3 text-left hover:bg-[#181825]"
    >
      <div>
        <p className="text-sm font-semibold text-[#cdd6f4]">{user.displayName || user.fullName}</p>
        <p className="text-xs text-[#a6adc8]">
          {user.username ? `@${user.username}` : 'No username'} · {user.email || 'No email'}
        </p>
      </div>
      <span className="text-xs font-semibold text-[#cba6f7]">Edit</span>
    </button>
  );

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onOpenSettings}
        className="flex w-full items-center justify-between rounded border border-[#313244] bg-[#181825] p-3.5 text-left hover:border-[#cba6f7]/50"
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
        <span className="text-xs font-semibold text-[#cba6f7]">Open</span>
      </button>

      {loading ? <div className="flex justify-center py-6"><Loader2 className="animate-spin text-[#cba6f7]" /></div> : null}

      {(['active', 'inactive', 'suspended'] as const).map((groupKey) => {
        const group = users.filter((u) => canonicalStatus(u.status) === groupKey);
        const legacy = groupKey === 'inactive' ? group.filter((u) => !!u.legacyImportId) : [];
        const regular = groupKey === 'inactive' ? group.filter((u) => !u.legacyImportId) : group;
        return (
          <section key={groupKey}>
            <h3 className="mb-2 text-sm font-bold text-[#cdd6f4]">
              {groupKey === 'active' ? 'Team members' : groupKey === 'inactive' ? 'Waiting for approval' : 'Suspended'}{' '}
              <span className="font-normal text-[#a6adc8]">({group.length})</span>
            </h3>
            {regular.map(userRow)}
            {legacy.length > 0 ? (
              <div>
                <button
                  type="button"
                  onClick={() => setLegacyExpanded(!legacyExpanded)}
                  className="flex w-full items-center justify-between border-b border-[#313244] py-3 text-left"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#cdd6f4]">Legacy accounts</p>
                    <p className="text-xs text-[#a6adc8]">{legacy.length} waiting for approval</p>
                  </div>
                  {legacyExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {legacyExpanded ? legacy.map(userRow) : null}
              </div>
            ) : null}
          </section>
        );
      })}

      {selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setSelected(null)}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#313244] bg-[#181825] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between border-b border-[#313244] pb-3">
              <h3 className="text-base font-semibold text-[#cdd6f4]">User Settings</h3>
              <button type="button" onClick={() => setSelected(null)} className="text-[#a6adc8]"><X size={18} /></button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-[#a6adc8]">User ID: {selected.id}</p>
              {(['email', 'username', 'displayName', 'fullName', 'birthdate', 'phone', 'description'] as const).map((field) => (
                <div key={field}>
                  <label className="mb-1 block text-xs capitalize text-[#a6adc8]">{field}</label>
                  <input
                    type={field === 'birthdate' ? 'date' : field === 'email' ? 'email' : field === 'phone' ? 'tel' : 'text'}
                    value={String(form[field] ?? '')}
                    onChange={(e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))}
                    className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]"
                  />
                </div>
              ))}
              <div>
                <label className="mb-1 block text-xs text-[#a6adc8]">Gender</label>
                <select value={String(form.gender ?? '')} onChange={(e) => setForm((prev) => ({ ...prev, gender: e.target.value }))} className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]">
                  <option value="">Not set</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <button type="button" disabled={saving} onClick={() => { void saveDetails(); }} className="w-full rounded bg-[#cba6f7] py-2 text-xs font-bold text-[#11111b] disabled:opacity-50">
                Save Profile Details
              </button>

              {selected.id !== currentUser.id ? (
                <div className="space-y-3 border-t border-[#313244] pt-3">
                  <div>
                    <label className="mb-1 block text-xs text-[#a6adc8]">Account Status</label>
                    <div className="flex gap-2">
                      {(['active', 'inactive', 'suspended'] as const).map((st) => (
                        <button key={st} type="button" onClick={() => setForm((prev) => ({ ...prev, status: st }))} className={`rounded border px-3 py-1.5 text-xs capitalize ${form.status === st ? 'border-[#cba6f7] bg-[#313244] text-[#cba6f7]' : 'border-[#313244] text-[#a6adc8]'}`}>
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#a6adc8]">Role</label>
                    {selected.role === 'admin' ? (
                      <p className="text-xs text-[#a6adc8]">Administrator roles are retained. Suspend the account to restrict access.</p>
                    ) : (
                      <div className="flex gap-2">
                        {(['member', 'admin'] as const).map((role) => (
                          <button key={role} type="button" onClick={() => setForm((prev) => ({ ...prev, role }))} className={`rounded border px-3 py-1.5 text-xs capitalize ${form.role === role ? 'border-[#cba6f7] bg-[#313244] text-[#cba6f7]' : 'border-[#313244] text-[#a6adc8]'}`}>
                            {role}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button type="button" disabled={saving} onClick={() => { void saveAccess(); }} className="rounded border border-[#cba6f7]/40 bg-[#1e1e2e] px-4 py-2 text-xs font-semibold text-[#cba6f7] disabled:opacity-50">
                    Save Access Changes
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#a6adc8]">Your own account status and role cannot be changed here.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
