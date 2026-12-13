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
      <h2 className="text-base font-semibold text-[#cdd6f4]">Notifications</h2>
      {sorted.length === 0 ? (
        <div className="rounded border border-[#313244] bg-[#181825] p-8 text-center">
          <Bell size={28} className="mx-auto mb-2 text-[#cba6f7]" />
          <p className="text-sm font-medium text-[#cdd6f4]">All caught up</p>
          <p className="mt-1 text-xs text-[#a6adc8]">New show alerts and @mentions will appear here.</p>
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
                    ? 'border-[#cba6f7]/50 bg-[#313244]/60'
                    : 'border-[#313244] bg-[#181825] opacity-80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {unread ? <span className="h-2 w-2 rounded-full bg-[#cba6f7]" /> : null}
                    <span className="text-sm font-semibold text-[#cdd6f4]">{item.title}</span>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#a6adc8]">{relativeTime(item.createdAt)}</span>
                </div>
                {item.body ? <p className="mt-1 text-xs text-[#cdd6f4]">{item.body}</p> : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
