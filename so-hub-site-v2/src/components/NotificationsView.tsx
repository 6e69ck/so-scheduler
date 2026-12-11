import { Bell } from 'lucide-react';
import { relativeTime } from '../lib/format';
import type { HubNotification } from '../lib/types';

export function NotificationsView({
  notifications,
  onOpenNotice,
}: {
  notifications: HubNotification[];
  onOpenNotice: (notice: HubNotification) => void;
}) {
  const sorted = [...notifications].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return (
    <div className="space-y-3">
      <h2 className="text-base font-semibold text-[#f5f4ed]">Notifications</h2>
      {sorted.length === 0 ? (
        <div className="rounded border border-white/10 bg-[#112320] p-8 text-center">
          <Bell size={28} className="mx-auto mb-2 text-[#55d6a2]" />
          <p className="text-sm font-medium text-[#f5f4ed]">All caught up</p>
          <p className="mt-1 text-xs text-[#9eafac]">New show alerts and @mentions will appear here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {sorted.map((item) => {
            const unread = !item.readAt;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenNotice(item)}
                className={`block w-full rounded-md border p-3.5 text-left transition ${
                  unread
                    ? 'border-[#55d6a2]/40 bg-[#152d28]'
                    : 'border-white/10 bg-[#112320] opacity-80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {unread ? <span className="h-2 w-2 rounded-full bg-[#55d6a2]" /> : null}
                    <span className="text-sm font-semibold text-[#f5f4ed]">{item.title}</span>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#9eafac]">{relativeTime(item.createdAt)}</span>
                </div>
                {item.body ? <p className="mt-1 text-xs text-[#d5dfd6]">{item.body}</p> : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
