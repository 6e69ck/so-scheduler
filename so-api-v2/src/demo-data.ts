import type { DemoStore, Event, Notification, Post, User } from './types.js';
import { hashPassword } from './auth.js';

const now = () => new Date().toISOString();
const daysFromNow = (days: number, hour: number, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setUTCHours(hour, minute, 0, 0);
  return date.toISOString();
};

export const DEMO_MEMBER_ID = '4b7e2a10';
export const DEMO_ADMIN_ID = 'a6c301ef';

export function createDemoStore(): DemoStore {
  const demoPasswordHash = hashPassword('password123');
  const users: User[] = [
    {
      id: DEMO_MEMBER_ID, email: 'maya@soaringeagles.ca', passwordHash: demoPasswordHash, username: 'mayachen', displayName: 'Maya Chen', fullName: 'Maya Chen',
      description: 'Performance team · Toronto', birthdate: '2000-05-15', gender: 'female', phone: null, pfp: null,
      creationTime: daysFromNow(-45, 12), lastActiveTime: now(), role: 'member', status: 'approved',
    },
    {
      id: '98d42b6f', email: 'alex@soaringeagles.ca', passwordHash: demoPasswordHash, username: 'alexrivera', displayName: 'Alex Rivera', fullName: 'Alex Rivera',
      description: 'Lion dance performer', birthdate: '1998-11-20', gender: 'male', phone: null, pfp: null,
      creationTime: daysFromNow(-32, 12), lastActiveTime: daysFromNow(-1, 12), role: 'member', status: 'approved',
    },
    {
      id: DEMO_ADMIN_ID, email: 'jordan@soaringeagles.ca', passwordHash: demoPasswordHash, username: 'jordankim', displayName: 'Jordan Kim', fullName: 'Jordan Kim',
      description: 'Team coordinator', birthdate: '1995-02-10', gender: 'non-binary', phone: null, pfp: null,
      creationTime: daysFromNow(-60, 12), lastActiveTime: now(), role: 'admin', status: 'approved',
    },
  ];

  const events: Event[] = [
    {
      id: 'e17a2026', title: 'Harbourfront Festival', description: 'A full team performance by the waterfront.',
      startsAt: daysFromNow(4, 15), endsAt: daysFromNow(4, 17), location: 'Harbourfront Centre, Toronto',
      capacity: 8, goingUserIds: [DEMO_MEMBER_ID, '98d42b6f'], noUserIds: [], sourceShowId: 'demo-v1-show-001', status: 'published',
    },
    {
      id: 'e28b2026', title: 'Community Night', description: 'An open gathering for members and friends.',
      startsAt: daysFromNow(9, 23), endsAt: daysFromNow(10, 1), location: 'Soaring Eagles Studio',
      capacity: null, goingUserIds: ['98d42b6f'], noUserIds: [], status: 'published',
    },
    {
      id: 'e39c2026', title: 'Winter Showcase', description: 'Our year-end performance and celebration.',
      startsAt: daysFromNow(17, 18), endsAt: daysFromNow(17, 21), location: 'Downtown Toronto',
      capacity: 12, goingUserIds: [DEMO_ADMIN_ID], noUserIds: [], status: 'published',
    },
  ];

  const posts: Post[] = [
    {
      id: 'f11d2026', type: 'info', title: 'Welcome to the new Hub',
      description: 'A new home for everything Soaring Eagles.',
      body: 'Find **shows**, team updates, and your notifications together. @everyone Take a look around!',
      createdAt: daysFromNow(-1, 14), authorId: DEMO_ADMIN_ID, attachments: [],
      mentionedUserIds: [], mentionEveryone: true,
    },
    {
      id: 'f22e2026', type: 'event', title: 'Harbourfront Festival',
      description: 'We are heading to the waterfront this weekend.',
      body: 'Please RSVP so we can confirm the roster. Call time will follow.',
      createdAt: daysFromNow(-1, 13), authorId: DEMO_ADMIN_ID, eventId: 'e17a2026',
      attachments: [], mentionedUserIds: [], mentionEveryone: false,
    },
    {
      id: 'f33f2026', type: 'info', title: 'Practice notes',
      description: 'A quick reminder for the team.',
      body: 'Bring your performance shoes to the next practice. @mayachen can help with costume sizing.',
      createdAt: daysFromNow(-2, 15), authorId: DEMO_ADMIN_ID, attachments: [],
      mentionedUserIds: [DEMO_MEMBER_ID], mentionEveryone: false,
    },
  ];

  const notifications: Notification[] = [
    {
      id: 'd11a2026', userId: DEMO_MEMBER_ID, type: 'mention', priority: 'high',
      title: 'Jordan mentioned you', body: 'Practice notes', createdAt: daysFromNow(-2, 15),
      readAt: null, postId: 'f33f2026',
    },
    {
      id: 'd22b2026', userId: DEMO_MEMBER_ID, type: 'event', priority: 'normal',
      title: 'New event: Harbourfront Festival', body: 'Please RSVP so we can confirm the roster.',
      createdAt: daysFromNow(-1, 13), readAt: null, postId: 'f22e2026',
    },
    {
      id: 'd33c2026', userId: DEMO_MEMBER_ID, type: 'info', priority: 'high',
      title: 'Welcome to the new Hub', body: 'Jordan posted an announcement for everyone.',
      createdAt: daysFromNow(-1, 14), readAt: null, postId: 'f11d2026',
    },
  ];

  return { users, events, posts, notifications };
}
