/**
 * Team API
 * ========
 * People who help run an account without its login. The owner invites by
 * username and sets switches per person; members accept and switch into the
 * account from their own sign-in. Money stays off unless the owner turns it on.
 *
 * @module lib/api/dehub/team
 */
import { apiCall } from './core';

export const TEAM_PERMS = ['post', 'drafts', 'approve', 'edit', 'delete', 'engage', 'dms', 'live', 'profile', 'money'] as const;
export type TeamPerm = (typeof TEAM_PERMS)[number];
export type TeamPerms = Record<TeamPerm, boolean>;
export type TeamRole = 'admin' | 'editor' | 'contributor' | 'custom';

export interface TeamPerson {
  address: string;
  username: string | null;
  displayName: string | null;
  avatarImageUrl: string | null;
}

export interface TeamMemberRow extends TeamPerson {
  status: 'invited' | 'active';
  role: TeamRole;
  perms: TeamPerms;
  invitedAt: string;
  acceptedAt: string | null;
}

export interface TeamMembershipRow {
  owner: TeamPerson;
  status: 'invited' | 'active';
  role: TeamRole;
  perms: TeamPerms;
  invitedAt: string;
  acceptedAt: string | null;
}

export interface TeamOverview {
  perms: TeamPerm[];
  presets: Record<'admin' | 'editor' | 'contributor', TeamPerms>;
  maxMembers: number;
  acting: { owner: TeamPerson; actor: TeamPerson; perms: TeamPerms | null } | null;
  members: TeamMemberRow[];
  teams: TeamMembershipRow[];
  pendingDrafts: number;
}

export interface TeamDraft {
  id: string;
  text: string;
  status: 'pending' | 'published' | 'declined' | 'withdrawn';
  author: TeamPerson;
  decidedBy: TeamPerson | null;
  decidedAt: string | null;
  tokenId: number | null;
  note: string | null;
  createdAt: string;
}

export interface TeamSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  address: string;
  actor: string;
  perms: TeamPerms;
  account: TeamPerson & { coverImageUrl?: string | null };
}

export interface TeamActivityItem {
  actor: TeamPerson;
  perm: TeamPerm;
  method: string;
  path: string;
  at: string;
}

export const getTeam = () => apiCall<TeamOverview>('/api/team', { requiresAuth: true });

export const inviteTeamMember = (input: { username: string; role: TeamRole; perms?: Partial<TeamPerms> }) =>
  apiCall<TeamOverview>('/api/team/invite', { method: 'POST', body: input, requiresAuth: true });

export const updateTeamMember = (member: string, input: { role?: TeamRole; perms?: Partial<TeamPerms> }) =>
  apiCall<TeamOverview>(`/api/team/members/${member}`, { method: 'PATCH', body: input, requiresAuth: true });

export const removeTeamMember = (member: string) =>
  apiCall<TeamOverview>(`/api/team/members/${member}`, { method: 'DELETE', requiresAuth: true });

export const respondTeamInvite = (owner: string, accept: boolean) =>
  apiCall<TeamOverview>(`/api/team/invites/${owner}/${accept ? 'accept' : 'decline'}`, { method: 'POST', requiresAuth: true });

export const leaveTeam = (owner: string) =>
  apiCall<TeamOverview>(`/api/team/teams/${owner}`, { method: 'DELETE', requiresAuth: true });

export const startTeamSession = (owner: string) =>
  apiCall<TeamSession>('/api/team/session', { method: 'POST', body: { owner }, requiresAuth: true });

export const getTeamActivity = () =>
  apiCall<{ items: TeamActivityItem[] }>('/api/team/activity', { requiresAuth: true });

export const getTeamDrafts = (status: 'pending' | 'published' | 'declined' = 'pending') =>
  apiCall<{ canApprove: boolean; items: TeamDraft[] }>('/api/team/drafts', { params: { status }, requiresAuth: true });

export const createTeamDraft = (text: string) =>
  apiCall<{ id: string; status: string }>('/api/team/drafts', { method: 'POST', body: { text }, requiresAuth: true });

export const publishTeamDraft = (id: string) =>
  apiCall<{ id: string; status: string; tokenId?: number | null }>(`/api/team/drafts/${id}/publish`, { method: 'POST', requiresAuth: true });

export const declineTeamDraft = (id: string, note?: string) =>
  apiCall<{ id: string; status: string }>(`/api/team/drafts/${id}/decline`, { method: 'POST', body: note ? { note } : {}, requiresAuth: true });

export const withdrawTeamDraft = (id: string) =>
  apiCall<{ id: string; status: string }>(`/api/team/drafts/${id}`, { method: 'DELETE', requiresAuth: true });
