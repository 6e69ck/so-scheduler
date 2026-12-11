import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { HubApiClient } from '../lib/api';
import type { MemberProfile } from '../lib/types';

export function MemberProfileModal({
  memberId,
  token,
  api,
  onClose,
}: {
  memberId: string | null;
  token: string;
  api: HubApiClient;
  onClose: () => void;
}) {
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!memberId) return;
    let active = true;
    setLoading(true);
    setError('');
    setProfile(null);
    api.memberProfile(token, memberId)
      .then((res) => { if (active) setProfile(res.user); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Could not load profile'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [memberId, token, api]);

  if (!memberId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-lg border border-white/10 bg-[#112320] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#f5f4ed]">Member Profile</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-[#9eafac] hover:bg-white/5">
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="animate-spin text-[#55d6a2]" /></div>
        ) : error ? (
          <p className="text-sm text-rose-300">{error}</p>
        ) : profile ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              {profile.pfp ? (
                <img src={profile.pfp} alt={profile.displayName} className="h-16 w-16 rounded-full object-cover" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#1a332e] text-xl font-bold text-[#55d6a2]">
                  {profile.displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-base font-semibold text-[#f5f4ed]">{profile.displayName}</p>
                {profile.username ? <p className="text-xs text-[#9eafac]">@{profile.username}</p> : null}
              </div>
            </div>
            {profile.description ? (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#d5dfd6]">{profile.description}</p>
            ) : (
              <p className="text-xs text-[#70827e]">No bio added yet.</p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
