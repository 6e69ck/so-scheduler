export type Role = 'member' | 'admin';
export type AccountStatus = 'active' | 'inactive' | 'suspended' | 'pending' | 'approved' | 'rejected';
export type CurrentAccountStatus = 'active' | 'inactive' | 'suspended';
export function normalizeAccountStatus(status: AccountStatus | string | null | undefined): CurrentAccountStatus {
  if (status === 'approved') return 'active';
  if (status === 'pending') return 'inactive';
  if (status === 'rejected') return 'suspended';
  if (status === 'active' || status === 'inactive' || status === 'suspended') return status;
  return 'inactive';
}
export function isActiveAccount(status: AccountStatus | string | null | undefined): boolean {
  return normalizeAccountStatus(status) === 'active';
}
export type IsoTime = string;

export interface User {
  id: string;
  email: string;
  passwordHash?: string;
  legacyImportId?: string;
  username: string;
  displayName: string;
  fullName: string;
  description: string;
  birthdate: string | null;
  gender: string | null;
  phone: string | null;
  pfp: string | null;
  creationTime: IsoTime;
  lastActiveTime: IsoTime;
  role: Role;
  status: AccountStatus;
}

export interface Event {
  id: string;
  title: string;
  description: string;
  startsAt: IsoTime;
  endsAt: IsoTime;
  location: string;
  capacity: number | null;
  arrivalLeadMinutes?: number | null;
  goingUserIds: string[];
  noUserIds: string[];
  sourceShowId?: string;
  status: 'published' | 'draft';
}

export interface Attachment {
  type: 'link' | 'image' | 'video';
  url: string;
  title?: string;
}

export interface Post {
  id: string;
  type: 'event' | 'info';
  title: string;
  description: string;
  body: string;
  createdAt: IsoTime;
  authorId: string;
  eventId?: string;
  attachments: Attachment[];
  mentionedUserIds: string[];
  mentionEveryone: boolean;
  editedAt?: IsoTime;
  editedBy?: string;
  editedByUsername?: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'mention' | 'event' | 'info';
  priority: 'high' | 'normal';
  title: string;
  body: string;
  createdAt: IsoTime;
  readAt: IsoTime | null;
  postId?: string;
  eventId?: string;
}

export interface DemoStore {
  users: User[];
  events: Event[];
  posts: Post[];
  notifications: Notification[];
}
