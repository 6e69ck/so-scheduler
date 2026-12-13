import Constants from 'expo-constants';
import { resolveApiOrigin } from './api-config';

export type User = {
  id: string; displayName: string; fullName: string; username?: string; role: 'admin' | 'member'; status: 'active' | 'inactive' | 'suspended' | 'pending' | 'approved' | 'rejected';
  email?: string; gender?: string | null; birthdate?: string | null; phone?: string | null;
  pfp?: string | null; description?: string; legacyImportId?: string;
};
export type Event = {
  id: string; title: string; description: string; startsAt: string; endsAt: string;
  location: string; capacity: number | null; goingUserIds: string[]; noUserIds: string[];
  sourceShowId?: string; status: string; arrivalLeadMinutes?: number | null;
};
export type CreateEventInput = Pick<Event, 'title' | 'description' | 'startsAt' | 'endsAt' | 'location' | 'capacity' | 'arrivalLeadMinutes'> & { status?: string } | { sourceShowId: string; description?: string; status?: string };
export type RosterMember = { id: string; username: string; displayName: string; pfp?: string | null; isRegistered?: boolean };
export type MemberProfile = { id: string; username: string; displayName: string; description: string; pfp: string | null };
export type Show = {
  _id: string; show: string; clientName: string; companyName: string; date: string;
  startTime: string; endTime: string; endDate?: string | null; location: string; billingAddress: string;
  billingName: string; billingPhone: string; notes: string;
  status: 'None' | 'Planning' | 'Confirmed' | 'Completed'; salesAssoc: string;
  clientPhone: string; clientEmail: string; totalPrice: number; gear: string[];
  staff: string[]; neededPeople: number; eventNumber?: number; linkedId?: string | null; v2EventId?: string | null;
  arrivalLeadMinutes?: number | null;
  surcharges: { name: string; value: string }[]; isPublished: boolean; publishedAt?: string | null;
};
export type ActiveShow = {
  id: string; title: string; startsAt: string; endsAt: string; arrivalAt?: string; arrivalLeadMinutes?: number; status: string; location: string;
  clientName: string; clientPhone: string; clientEmail: string; notes: string;
  gear: string[]; staff: string[]; neededPeople: number;
};
export type Transaction = { _id: string; amount: number; type: string; category: string; account: string; intent: string; date: string; notes: string; receiptUrl: string; eventId?: string | null };
export type Invoice = { _id: string; type: string; eventId?: string | null; shortHash?: string; hash?: string; customTotal?: number; createdAt?: string };
export type EventDetails = {
  event: Event;
  roster: { going: RosterMember[]; notGoing: RosterMember[]; pending: RosterMember[] };
  admin?: { show: Show | null; transactions: Transaction[]; invoices: Invoice[] };
};
export type Post = {
  id: string; type: 'event' | 'info'; title: string; description: string; body: string;
  createdAt: string; authorId: string; eventId?: string; editedAt?: string; editedBy?: string; editedByUsername?: string; attachments: { type: 'link' | 'image' | 'video'; url: string; title?: string }[];
};
export type PostAttachment = { type: 'link' | 'image' | 'video'; url: string; title?: string };
export type Notification = {
  id: string; userId: string; type: string; priority: 'high' | 'normal';
  title: string; body: string; createdAt: string; readAt?: string | null; postId?: string; eventId?: string;
};
export type Bootstrap = { currentUser: User; users: RosterMember[]; posts: Post[]; events: Event[]; notifications: Notification[] };

export type McpScope = 'shows:read' | 'shows:write' | 'invoices:read' | 'invoices:write';
export type McpTokenRecord = {
  id: string; name: string; tokenPrefix: string; userId: string; scopes: McpScope[];
  source: 'manual' | 'oauth'; clientId?: string | null;
  createdAt: string; lastUsedAt: string | null; expiresAt: string | null; revokedAt: string | null;
};
export type McpAuditLogEntry = {
  id: string; timestamp: string; actorUserId: string; actorEmail: string;
  tokenId: string | null; tokenPrefix: string | null; authMethod: 'bearer' | 'oauth' | 'admin_session';
  toolName: string; resourceType: string; resourceId: string | null; status: 'ok' | 'denied' | 'error'; summary: string;
};
export type McpConfigResponse = {
  endpointUrl: string; oauthMetadataUrl: string; availableScopes: McpScope[];
  tokens: McpTokenRecord[]; auditLogs: McpAuditLogEntry[];
};

export const API_URL = resolveApiOrigin({
  configuredUrl: process.env.EXPO_PUBLIC_API_URL,
  hostUri: Constants.expoConfig?.hostUri,
  development: __DEV__,
});
