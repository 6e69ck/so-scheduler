export type Role = 'member' | 'admin';
export type AccountStatus = 'pending' | 'approved' | 'rejected';
export type IsoTime = string;

export interface User {
  id: string;
  email: string;
  passwordHash?: string;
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
  postId: string;
}

export interface DemoStore {
  users: User[];
  events: Event[];
  posts: Post[];
  notifications: Notification[];
}
