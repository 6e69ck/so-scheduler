import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { CalendarDays, Check, Clock3, Edit2, ExternalLink, Mail, MapPin, Phone, Plus, Trash2, Users, X } from 'lucide-react';
import type { HubApiClient } from '../lib/api';
import { extractYouTubeId, formatPhone, relativeTime, staffingBadgeClass, torontoDate, torontoTime } from '../lib/format';
import type { ActiveShow, Event, Post, PostAttachment, RosterMember, User } from '../lib/types';
import { PostEditorModal } from './PostEditorModal';

function Avatar({
  userId,
  name,
  pfp,
  size = 'h-7 w-7 text-xs',
  onClick,
}: {
  userId?: string;
  name: string;
  pfp?: string | null;
  size?: string;
  onClick?: () => void;
}) {
  const inner = pfp ? (
    <img src={pfp} alt={name} className={`${size} rounded-full border border-[#1e1e2e] object-cover`} />
  ) : (
    <div className={`${size} flex items-center justify-center rounded-full border border-[#1e1e2e] bg-[#313244] font-semibold text-[#cba6f7]`}>
      {(name || '?').slice(0, 1).toUpperCase()}
    </div>
  );
  if (!onClick || !userId) return inner;
  return (
    <button type="button" onClick={onClick} className="rounded-full transition hover:opacity-85" title={name}>
      {inner}
    </button>
  );
}

function AttachmentView({
  att,
  token,
  api,
  onLightbox,
}: {
  att: PostAttachment;
  token: string;
  api: HubApiClient;
  onLightbox: (url: string, title?: string) => void;
}) {
  const [resolvedUrl, setResolvedUrl] = useState<string>(att.url.startsWith('r2://') ? '' : att.url);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!att.url.startsWith('r2://')) {
      setResolvedUrl(att.url);
      return;
    }
    let active = true;
    api.readMediaUrl(token, att.url.slice(5))
      .then((res) => { if (active) setResolvedUrl(res.url); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [att.url, token, api]);

  if (failed) {
    return <div className="rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-xs text-[#f38ba8]">Attachment unavailable</div>;
  }
  if (!resolvedUrl) {
    return <div className="rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-xs text-[#a6adc8]">Loading media…</div>;
  }

  const ytId = extractYouTubeId(resolvedUrl);
  if (ytId) {
    return (
      <div className="overflow-hidden rounded border border-[#313244] bg-black">
        <iframe
          src={`https://www.youtube.com/embed/${ytId}`}
          title={att.title || 'YouTube video'}
          className="aspect-video w-full"
          allowFullScreen
        />
      </div>
    );
  }

  if (att.type === 'image') {
    return (
      <button type="button" onClick={() => onLightbox(resolvedUrl, att.title)} className="block w-full overflow-hidden rounded border border-[#313244] bg-[#1e1e2e]">
        <img src={resolvedUrl} alt={att.title || 'Post image'} className="max-h-80 w-full object-cover" />
      </button>
    );
  }

  if (att.type === 'video') {
    return (
      <video src={resolvedUrl} controls className="max-h-80 w-full rounded border border-[#313244] bg-black" />
    );
  }

  return (
    <a
      href={resolvedUrl}
      target="_blank"
      rel="noreferrer"
      className="flex items-center justify-between gap-2 rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-xs text-[#cba6f7] hover:border-[#cba6f7]/50"
    >
      <span className="truncate">{att.title || resolvedUrl}</span>
      <ExternalLink size={14} className="shrink-0" />
    </a>
  );
}

export function HomeView({
  currentUser,
  users,
  posts,
  events,
  activeShow,
  pfpByUserId,
  token,
  api,
  onRsvp,
  onOpenEvent,
  onOpenMember,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
}: {
  currentUser: User;
  users: RosterMember[];
  posts: Post[];
  events: Event[];
  activeShow: ActiveShow | null;
  pfpByUserId: Record<string, string | null>;
  token: string;
  api: HubApiClient;
  onRsvp: (eventId: string, response: 'going' | 'no') => Promise<void>;
  onOpenEvent: (eventId: string) => void;
  onOpenMember: (memberId: string) => void;
  onCreatePost: (payload: Parameters<HubApiClient['createPost']>[1]) => Promise<void>;
  onUpdatePost: (postId: string, payload: Parameters<HubApiClient['updatePost']>[2]) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
}) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [expandedPosts, setExpandedPosts] = useState<Record<string, boolean>>({});
  const [lightbox, setLightbox] = useState<{ url: string; title?: string } | null>(null);

  const isAdmin = currentUser.role === 'admin';
  const sortedPosts = [...posts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  function confirmDelete(post: Post) {
    if (window.confirm(`Delete "${post.title}"? Linked shows will remain.`)) {
      void onDeletePost(post.id);
    }
  }

  return (
    <div className="space-y-5">
      {activeShow ? (
        <div className="rounded-md border border-[#cba6f7]/40 bg-[#181825] p-4 shadow-lg">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#cba6f7]">
              <span className="h-2 w-2 rounded-full bg-[#cba6f7]" /> Active Show
            </span>
            <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${staffingBadgeClass(activeShow.staff.length, activeShow.neededPeople)}`}>
              ({activeShow.staff.length}/{activeShow.neededPeople || 0}) Staff
            </span>
          </div>
          <h2 className="text-lg font-bold text-[#cdd6f4]">{activeShow.title}</h2>
          <div className="mt-2 grid gap-1.5 text-xs text-[#cdd6f4] sm:grid-cols-2">
            {activeShow.arrivalAt ? (
              <div className="flex items-center gap-1.5 text-[#cba6f7]">
                <Clock3 size={14} /> Arrival {torontoTime(activeShow.arrivalAt)} ({activeShow.arrivalLeadMinutes ?? 30}m early)
              </div>
            ) : null}
            <div className="flex items-center gap-1.5">
              <CalendarDays size={14} /> {torontoDate(activeShow.startsAt)} · {torontoTime(activeShow.startsAt)}–{torontoTime(activeShow.endsAt)}
            </div>
            {activeShow.location ? (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeShow.location)}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-[#cba6f7] hover:underline"
              >
                <MapPin size={14} /> {activeShow.location}
              </a>
            ) : null}
            {activeShow.clientName || activeShow.clientPhone || activeShow.clientEmail ? (
              <div className="flex flex-wrap items-center gap-2.5">
                {activeShow.clientName ? <span>Client: {activeShow.clientName}</span> : null}
                {activeShow.clientPhone ? (
                  <a href={`tel:${activeShow.clientPhone.replace(/\D/g, '')}`} className="inline-flex items-center gap-1 text-[#cba6f7] hover:underline">
                    <Phone size={12} /> {formatPhone(activeShow.clientPhone)}
                  </a>
                ) : null}
                {activeShow.clientEmail ? (
                  <a href={`mailto:${activeShow.clientEmail}`} className="inline-flex items-center gap-1 text-[#cba6f7] hover:underline">
                    <Mail size={12} /> {activeShow.clientEmail}
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
          {activeShow.gear.length > 0 ? (
            <p className="mt-2 text-xs text-[#a6adc8]">Gear: {activeShow.gear.join(', ')}</p>
          ) : null}
          {activeShow.notes ? (
            <p className="mt-1.5 text-xs text-[#cdd6f4]">{activeShow.notes}</p>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-[#cdd6f4]">Team Feed</h2>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#cba6f7] px-3.5 py-1.5 text-xs font-bold text-[#11111b] hover:opacity-90"
          >
            <Plus size={14} /> New Post
          </button>
        ) : null}
      </div>

      {sortedPosts.length === 0 ? (
        <div className="rounded border border-[#313244] bg-[#181825] p-6 text-center text-sm text-[#a6adc8]">
          No posts yet.
        </div>
      ) : (
        <div className="space-y-3">
          {sortedPosts.map((post) => {
            const author = users.find((u) => u.id === post.authorId);
            const authorName = author?.displayName || 'Soaring Eagles';
            const linkedEvent = post.eventId ? events.find((ev) => ev.id === post.eventId) : undefined;
            const goingIds = linkedEvent?.goingUserIds || [];
            const isGoing = goingIds.includes(currentUser.id);
            const isNo = linkedEvent?.noUserIds.includes(currentUser.id);
            const expanded = !!expandedPosts[post.id];
            const needsExpand = post.body.length > 260;
            const displayBody = !expanded && needsExpand ? `${post.body.slice(0, 260)}…` : post.body;

            return (
              <article key={post.id} className="border-y border-[#313244] bg-[#181825] p-4 sm:rounded-md sm:border">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Avatar
                      userId={author?.id}
                      name={authorName}
                      pfp={pfpByUserId[post.authorId] ?? author?.pfp}
                      onClick={author ? () => onOpenMember(author.id) : undefined}
                    />
                    <div>
                      <p className="text-xs font-semibold text-[#cdd6f4]">{authorName}</p>
                      <p className="text-[11px] text-[#a6adc8]">
                        {relativeTime(post.createdAt)}
                        {post.editedAt ? ` · edited ${relativeTime(post.editedAt)}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${post.type === 'event' ? 'bg-[#cba6f7]/15 text-[#cba6f7]' : 'bg-[#313244] text-[#cdd6f4]'}`}>
                      {post.type}
                    </span>
                    {isAdmin ? (
                      <>
                        <button type="button" onClick={() => setEditingPost(post)} aria-label="Edit post" className="rounded p-1 text-[#a6adc8] hover:bg-[#313244] hover:text-[#cdd6f4]">
                          <Edit2 size={14} />
                        </button>
                        <button type="button" onClick={() => confirmDelete(post)} aria-label="Delete post" className="rounded p-1 text-[#a6adc8] hover:bg-[#313244] hover:text-[#f38ba8]">
                          <Trash2 size={14} />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                <h3 className="text-base font-semibold text-[#cdd6f4]">{post.title}</h3>
                {post.description ? <p className="mt-1 text-xs text-[#a6adc8]">{post.description}</p> : null}

                <div className="rich-text mt-2 text-sm leading-relaxed text-[#cdd6f4]">
                  <ReactMarkdown>{displayBody}</ReactMarkdown>
                </div>
                {needsExpand ? (
                  <button
                    type="button"
                    onClick={() => setExpandedPosts((prev) => ({ ...prev, [post.id]: !expanded }))}
                    className="mt-1 text-xs font-semibold text-[#cba6f7]"
                  >
                    {expanded ? 'Show less' : 'Read more'}
                  </button>
                ) : null}

                {post.attachments.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {post.attachments.map((att, idx) => (
                      <AttachmentView
                        key={`${post.id}-att-${idx}`}
                        att={att}
                        token={token}
                        api={api}
                        onLightbox={(url, attTitle) => setLightbox({ url, title: attTitle })}
                      />
                    ))}
                  </div>
                ) : null}

                {linkedEvent ? (
                  <div className="mt-3 border-t border-[#313244] pt-3">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#a6adc8]">
                      <span>
                        {torontoDate(linkedEvent.startsAt)} · {torontoTime(linkedEvent.startsAt)}
                        {linkedEvent.location ? ` · ${linkedEvent.location}` : ''}
                      </span>
                      <button type="button" onClick={() => onOpenEvent(linkedEvent.id)} className="font-semibold text-[#cba6f7] hover:underline">
                        Show details →
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <div className="flex -space-x-2">
                          {goingIds.slice(0, 3).map((uid, idx) => {
                            const member = users.find((u) => u.id === uid);
                            const label = member?.displayName || 'Member';
                            return (
                              <Avatar
                                key={`${uid}-${idx}`}
                                userId={member?.id}
                                name={label}
                                pfp={pfpByUserId[uid] ?? member?.pfp}
                                size="h-6 w-6 text-[10px]"
                                onClick={member ? () => onOpenMember(member.id) : undefined}
                              />
                            );
                          })}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs text-[#a6adc8]">
                          <Users size={13} /> {goingIds.length} going
                          {linkedEvent.capacity ? ` (${goingIds.length}/${linkedEvent.capacity})` : ''}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => { void onRsvp(linkedEvent.id, 'going'); }}
                          className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold transition ${
                            isGoing ? 'bg-[#cba6f7] text-[#11111b]' : 'border border-[#313244] bg-[#1e1e2e] text-[#cdd6f4] hover:border-[#cba6f7]/50'
                          }`}
                        >
                          <Check size={13} /> Going
                        </button>
                        <button
                          type="button"
                          onClick={() => { void onRsvp(linkedEvent.id, 'no'); }}
                          className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold transition ${
                            isNo ? 'border border-[#f38ba8]/60 bg-[#f38ba8]/20 text-[#f38ba8]' : 'border border-[#313244] bg-[#1e1e2e] text-[#cdd6f4] hover:border-[#f38ba8]/40'
                          }`}
                        >
                          <X size={13} /> No
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {composerOpen ? (
        <PostEditorModal
          mode="create"
          events={events}
          onClose={() => setComposerOpen(false)}
          onSave={onCreatePost}
        />
      ) : null}

      {editingPost ? (
        <PostEditorModal
          mode="edit"
          initialPost={editingPost}
          events={events}
          onClose={() => setEditingPost(null)}
          onSave={async (payload) => {
            await onUpdatePost(editingPost.id, {
              title: payload.title,
              description: payload.description,
              body: payload.body,
              attachments: payload.attachments,
            });
          }}
        />
      ) : null}

      {lightbox ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setLightbox(null)}>
          <div className="relative max-h-[90vh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setLightbox(null)} aria-label="Close image" className="absolute -top-9 right-0 text-[#cdd6f4]">
              <X size={22} />
            </button>
            <img src={lightbox.url} alt={lightbox.title || 'Preview'} className="max-h-[85vh] rounded object-contain" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
