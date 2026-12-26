/**
 * Settings → Team.
 * ================
 * Owner side: invite people by username, pick what each can do with one
 * switch per kind of action, remove them, approve their drafts and see what
 * they did. Member side: accept invites and open the accounts you help run.
 * Inside a team session: what you may do here, drafts, and the way back.
 *
 * The server enforces every switch (riftn-backend common/util/team-access.ts);
 * this screen only edits them and explains them.
 */
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { searchUsers } from '@/lib/api/dehub/users';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import TeamIcon from '@/components/ui/cut-icons/team';
import Check from '@/components/ui/cut-icons/check';
import X from '@/components/ui/cut-icons/close';
import ChevronIcon from '@/components/ui/cut-icons/next';
import { AuthContext } from '@/contexts/AuthContext';
import { buildAvatarUrl, deviceWidth } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import {
  TEAM_PERMS,
  createTeamDraft,
  declineTeamDraft,
  getTeam,
  getTeamActivity,
  getTeamDrafts,
  inviteTeamMember,
  leaveTeam,
  publishTeamDraft,
  removeTeamMember,
  respondTeamInvite,
  updateTeamMember,
  withdrawTeamDraft,
  type TeamMemberRow,
  type TeamOverview,
  type TeamPerm,
  type TeamPerms,
  type TeamPerson,
  type TeamRole,
} from '@/lib/api/dehub/team';
import { SETTINGS_CONTROL_CLASS, SETTINGS_FIELD_CLASS, SETTINGS_HEADING_CLASS, SETTINGS_INLINE_ACTION_CLASS } from './SettingsRow';
import { personName, personHandle, initialOf } from '@/lib/person-name';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';

export const TEAM_QUERY_KEY = ['team-overview'] as const;
const ROLES: TeamRole[] = ['admin', 'editor', 'contributor', 'custom'];

type T = ReturnType<typeof useTranslation>['t'];

export function teamPermCopy(t: T, perm: TeamPerm): { title: string; help: string } {
  const copy: Record<TeamPerm, [string, string]> = {
    post: ['Post', 'Posts, Moments, notes and reposts'],
    drafts: ['Write drafts', 'Write posts for you to approve'],
    approve: ['Approve drafts', 'Post drafts other members wrote'],
    edit: ['Edit posts', 'Change posts already up'],
    delete: ['Delete posts', 'Take posts and Moments down'],
    engage: ['Reply and react', 'Comments, likes, votes and follows'],
    dms: ['Messages', 'Read and reply to your DMs'],
    live: ['Go live', 'Start lives and run your live room'],
    profile: ['Edit profile', 'Name, photo, bio, blocks and mutes'],
    money: ['Tips and payments', 'Send tips, buy and pay from your account'],
  };
  const [title, help] = copy[perm];
  return { title: t(`teamAccess.perm.${perm}`, title), help: t(`teamAccess.permHelp.${perm}`, help) };
}

function roleCopy(t: T, role: TeamRole): { title: string; help: string } {
  const copy: Record<TeamRole, [string, string]> = {
    admin: ['Admin', 'Everything except money'],
    editor: ['Editor', 'Posts, edits and replies'],
    contributor: ['Contributor', 'Drafts and replies'],
    custom: ['Custom', 'Your own mix of switches'],
  };
  const [title, help] = copy[role];
  return { title: t(`teamAccess.role.${role}`, title), help: t(`teamAccess.roleHelp.${role}`, help) };
}

function Face({ person, size = 40 }: { person: TeamPerson; size?: number }) {
  const name = person.displayName || person.username || '';
  return (
    <Avatar className="flex-shrink-0" style={{ width: size, height: size }}>
      {person.avatarImageUrl && (
        <AvatarImage src={buildAvatarUrl(person.address, person.avatarImageUrl, deviceWidth(size))} alt="" className="object-cover" />
      )}
      <AvatarFallback className="bg-zinc-700 text-sm font-medium text-white">{initialOf(name)}</AvatarFallback>
    </Avatar>
  );
}

function PersonLine({ person, extra }: { person: TeamPerson; extra?: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-medium text-white">{personName(person)}</span>
      <span className="block truncate text-[13px] text-zinc-400">
        {[person.username && `@${person.username}`, extra].filter(Boolean).map((part, i) => (
          <span key={i}>{i > 0 && ' · '}{part}</span>
        ))}
      </span>
    </span>
  );
}

function errorText(error: unknown, fallback: string): string {
  const message = (error as { message?: string })?.message;
  return message && message.length < 200 ? message : fallback;
}

/** Ten switches, one per kind of action. Money sits last with its own warning. */
function PermSwitches({ perms, disabled, onChange }: { perms: TeamPerms; disabled?: boolean; onChange: (perm: TeamPerm, value: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <div className="divide-y divide-white/[0.06]">
      {TEAM_PERMS.map((perm) => {
        const { title, help } = teamPermCopy(t, perm);
        return (
          <label key={perm} data-team-perm={perm} className="flex cursor-pointer items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-white">{title}</span>
              <span className="block text-[13px] leading-snug text-zinc-400">
                {perm === 'money' ? t('teamAccess.moneyWarn', 'Lets them send tips, buy and pay from your account. Off unless you turn it on.') : help}
              </span>
            </span>
            <Switch checked={perms[perm]} disabled={disabled} onCheckedChange={(value) => onChange(perm, value)} aria-label={title} />
          </label>
        );
      })}
    </div>
  );
}

function RolePicker({ value, onChange, disabled }: { value: TeamRole; onChange: (role: TeamRole) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t('teamAccess.roleLabel', 'Role')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {ROLES.map((role) => {
        const { title, help } = roleCopy(t, role);
        const selected = value === role;
        return (
          <button
            key={role}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            data-team-role={role}
            onClick={() => onChange(role)}
            className={cn(
              'relative rounded-lg px-3 py-2.5 text-left transition-colors disabled:opacity-50',
              selected ? 'bg-white/[0.12]' : '[@media(hover:hover)]:hover:bg-white/[0.06]',
            )}
          >
            {selected && <Check className="absolute right-2.5 top-2.5 h-3.5 w-3.5 text-white" />}
            <span className="block pr-5 text-sm font-semibold text-white">{title}</span>
            <span className="block text-[12px] leading-snug text-zinc-400">{help}</span>
          </button>
        );
      })}
    </div>
  );
}

function MemberCard({ member, onSaved }: { member: TeamMemberRow; onSaved: (next: TeamOverview) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const save = async (input: { role?: TeamRole; perms?: Partial<TeamPerms> }) => {
    setBusy(true);
    try {
      onSaved(await updateTeamMember(member.address, input));
    } catch (error) {
      toast.error(errorText(error, t('teamAccess.saveFailed', "Couldn't save that. Try again.")));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      onSaved(await removeTeamMember(member.address));
      toast.success(t('teamAccess.removed', 'Removed. Their access ended right away.'));
    } catch (error) {
      toast.error(errorText(error, t('teamAccess.saveFailed', "Couldn't save that. Try again.")));
      setBusy(false);
    }
  };

  const onCount = TEAM_PERMS.filter((p) => member.perms[p]).length;
  const status = member.status === 'invited' ? t('teamAccess.invitedStatus', 'Invite sent') : roleCopy(t, member.role).title;

  return (
    <div data-team-member={member.username || member.address} className="rounded-xl border border-zinc-700/60 bg-zinc-800/50">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left">
        <Face person={member} />
        <PersonLine person={member} extra={status} />
        <span className="flex-shrink-0 text-[13px] text-zinc-400">
          {t('teamAccess.switchesOn', '{{count}} of {{total}} on', { count: onCount, total: TEAM_PERMS.length })}
        </span>
        <ChevronIcon className={cn('h-4 w-4 flex-shrink-0 text-zinc-400 transition-transform duration-200', open && 'rotate-90')} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-white/[0.06] px-3 pb-3 pt-3">
          <RolePicker
            value={member.role}
            disabled={busy}
            onChange={(role) => void save(role === 'custom' ? { role, perms: member.perms } : { role, perms: { money: member.perms.money } })}
          />
          <PermSwitches
            perms={member.perms}
            disabled={busy}
            onChange={(perm, value) => void save({ role: 'custom', perms: { ...member.perms, [perm]: value } })}
          />
          {member.role !== 'custom' && (
            <p className="text-[12px] text-zinc-500">
              {t('teamAccess.presetNote', 'Changing a switch makes this a custom role.')}
            </p>
          )}
          <div className="flex justify-end gap-2">
            {confirmRemove ? (
              <>
                <Button type="button" variant="secondary" className={SETTINGS_CONTROL_CLASS} disabled={busy} onClick={() => setConfirmRemove(false)}>
                  {t('common.cancel', 'Cancel')}
                </Button>
                <Button type="button" variant="destructive" className="h-9 rounded-xl" disabled={busy} onClick={() => void remove()}>
                  {t('teamAccess.removeConfirm', 'Remove now')}
                </Button>
              </>
            ) : (
              <Button type="button" variant="secondary" className={cn(SETTINGS_CONTROL_CLASS, 'text-red-300')} disabled={busy} onClick={() => setConfirmRemove(true)}>
                {member.status === 'invited' ? t('teamAccess.cancelInvite', 'Cancel invite') : t('teamAccess.remove', 'Remove from team')}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function InviteForm({ overview, onSaved }: { overview: TeamOverview; onSaved: (next: TeamOverview) => void }) {
  const { t } = useTranslation();
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<TeamRole>('editor');
  const [perms, setPerms] = useState<TeamPerms>(() => ({ ...overview.presets.editor }));
  const [saving, setSaving] = useState(false);
  const full = overview.members.length >= overview.maxMembers;

  const ownerAddress = useContext(AuthContext)?.walletAddress?.toLowerCase();
  const [picked, setPicked] = useState(false);
  const term = username.trim().replace(/^@/, '');
  const debounced = useDebouncedValue(term, 250);
  const searching = !picked && !saving && !full && term.length >= 2 && term === debounced;
  const matches = useQuery({
    queryKey: ['team-invite-people', debounced],
    enabled: searching,
    staleTime: 30_000,
    queryFn: async () => {
      const users = (await searchUsers({ q: debounced, limit: 6 })).data ?? [];
      return users.flatMap(user => {
        const address = user.address || user.wallet_address;
        if (!user.username || !address) return [];
        return [{ address, username: user.username, displayName: user.displayName ?? null, avatarImageUrl: user.avatarImageUrl ?? null }];
      });
    },
  });
  const suggestions = searching ? (matches.data ?? []).filter(person =>
    person.address.toLowerCase() !== ownerAddress &&
    !overview.members.some(member => member.address.toLowerCase() === person.address.toLowerCase())
  ) : [];
  const editUsername = (value: string) => {
    setPicked(false);
    setUsername(value);
  };

  const pickRole = (next: TeamRole) => {
    setRole(next);
    if (next !== 'custom') setPerms({ ...overview.presets[next], money: perms.money });
  };

  const send = async () => {
    const name = username.trim().replace(/^@/, '');
    if (!name || saving || full) return;
    setSaving(true);
    try {
      onSaved(await inviteTeamMember({ username: name, role, perms }));
      setUsername('');
      toast.success(t('teamAccess.invited', 'Invite sent to @{{name}}', { name }));
    } catch (error) {
      toast.error(errorText(error, t('teamAccess.inviteFailed', "Couldn't send that invite. Try again.")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-team-invite className="space-y-3">
      <div className="flex gap-2">
        <Input
          value={username}
          onChange={(e) => editUsername(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void send(); }}
          placeholder={t('teamAccess.invitePlaceholder', 'Their username')}
          aria-label={t('teamAccess.invitePlaceholder', 'Their username')}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          disabled={saving || full}
          className={cn(SETTINGS_FIELD_CLASS, 'text-base sm:text-sm')}
        />
        <Button type="button" onClick={() => void send()} disabled={!username.trim() || saving || full} loading={saving} className={SETTINGS_INLINE_ACTION_CLASS}>
          {t('teamAccess.invite', 'Invite')}
        </Button>
      </div>
      {suggestions.map(person => (
        <button type="button" key={person.address} className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
          onClick={() => { setUsername(person.username); setPicked(true); }}>
          <Face person={person} size={32} />
          <PersonLine person={person} />
        </button>
      ))}
      <RolePicker value={role} onChange={pickRole} disabled={saving} />
      {role === 'custom' ? (
        <PermSwitches perms={perms} disabled={saving} onChange={(perm, value) => setPerms((prev) => ({ ...prev, [perm]: value }))} />
      ) : (
        <label className="flex cursor-pointer items-center gap-3 py-1">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-white">{teamPermCopy(t, 'money').title}</span>
            <span className="block text-[13px] leading-snug text-zinc-400">
              {t('teamAccess.moneyWarn', 'Lets them send tips, buy and pay from your account. Off unless you turn it on.')}
            </span>
          </span>
          <Switch checked={perms.money} disabled={saving} onCheckedChange={(money) => setPerms((prev) => ({ ...prev, money }))} aria-label={teamPermCopy(t, 'money').title} />
        </label>
      )}
      {full && <p className="text-[13px] text-zinc-400">{t('teamAccess.full', 'Your team is full ({{count}} people).', { count: overview.maxMembers })}</p>}
    </div>
  );
}

function DraftsSection({ canApprove, canWrite }: { canApprove: boolean; canWrite: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const drafts = useQuery({ queryKey: ['team-drafts'], queryFn: () => getTeamDrafts('pending'), staleTime: 15_000 });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['team-drafts'] });
    void queryClient.invalidateQueries({ queryKey: TEAM_QUERY_KEY });
  };

  const run = async (id: string, action: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await action();
      toast.success(done);
      refresh();
    } catch (error) {
      toast.error(errorText(error, t('teamAccess.saveFailed', "Couldn't save that. Try again.")));
    } finally {
      setBusy(null);
    }
  };

  const items = drafts.data?.items ?? [];
  if (!canApprove && !canWrite) return null;
  // Someone who only approves has nothing to do here until a draft comes in.
  if (!canWrite && items.length === 0 && !drafts.isLoadingError) return null;

  return (
    <section data-team-drafts>
      <h3 className={SETTINGS_HEADING_CLASS}>{canWrite ? t('drafts.title', 'Drafts') : t('teamAccess.draftsHeading', 'Drafts waiting')}</h3>
      {canWrite && (
        <div className="mb-3 space-y-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('teamAccess.draftPlaceholder', 'Write a post for the owner to approve')}
            className={cn(SETTINGS_FIELD_CLASS, 'min-h-[88px] py-2 text-base sm:text-sm')}
            maxLength={5000}
          />
          <div className="flex justify-end">
            <Button
              type="button"
              disabled={!text.trim() || busy === 'new'}
              loading={busy === 'new'}
              className={SETTINGS_CONTROL_CLASS}
              onClick={() => void run('new', async () => { await createTeamDraft(text.trim()); setText(''); }, t('teamAccess.draftSent', 'Sent for approval'))}
            >
              {t('teamAccess.sendDraft', 'Send for approval')}
            </Button>
          </div>
        </div>
      )}
      {drafts.isLoadingError ? <LoadFailed onRetry={() => void drafts.refetch()} /> : null}
      {items.length > 0 && (
        <div className="divide-y divide-white/10">
          {items.map((draft) => (
            <div key={draft.id} data-team-draft className="py-3 first:pt-0">
              <div className="mb-2 flex items-center gap-2">
                <ProfileFaceLink person={draft.author} name={personName(draft.author)}>
                  <Face person={draft.author} size={24} />
                </ProfileFaceLink>
                <span className="truncate text-[13px] text-zinc-400">
                  {t('teamAccess.draftBy', 'by @{{name}}', { name: personName({ username: draft.author.username }) })}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm text-white">{draft.text}</p>
              <div className="mt-3 flex justify-end gap-2">
                {drafts.data?.canApprove ? (
                  <>
                    <Button type="button" variant="secondary" className={SETTINGS_CONTROL_CLASS} disabled={!!busy}
                      onClick={() => void run(draft.id, () => declineTeamDraft(draft.id), t('teamAccess.draftDeclined', 'Draft turned down'))}>
                      {t('teamAccess.decline', 'Decline')}
                    </Button>
                    <Button type="button" className="h-9 rounded-xl" disabled={!!busy} loading={busy === draft.id}
                      onClick={() => void run(draft.id, () => publishTeamDraft(draft.id), t('teamAccess.draftPosted', 'Posted'))}>
                      {t('teamAccess.approvePost', 'Approve and post')}
                    </Button>
                  </>
                ) : (
                  <Button type="button" variant="secondary" className={SETTINGS_CONTROL_CLASS} disabled={!!busy}
                    onClick={() => void run(draft.id, () => withdrawTeamDraft(draft.id), t('teamAccess.draftWithdrawn', 'Draft taken back'))}>
                    {t('teamAccess.withdraw', 'Take back')}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ActivitySection() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const activity = useQuery({ queryKey: ['team-activity'], queryFn: getTeamActivity, enabled: open, staleTime: 30_000 });
  const items = activity.data?.items ?? [];
  return (
    <section data-team-activity>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={cn(SETTINGS_HEADING_CLASS, 'mb-2 w-full text-left')}>
        <span className="flex-1">{t('teamAccess.activityHeading', 'What your team did')}</span>
        <ChevronIcon className={cn('h-4 w-4 transition-transform duration-200', open && 'rotate-90')} />
      </button>
      {open && (
        activity.isLoading ? (
          <PageRowsLoading rows={3} bare />
        ) : activity.isLoadingError ? (
          <LoadFailed onRetry={() => void activity.refetch()} />
        ) : items.length === 0 ? (
          <p className="text-[13px] text-zinc-400">{t('teamAccess.noActivity', 'Nothing yet.')}</p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {items.map((item, i) => (
              <li key={i} className="flex items-center gap-3 py-2">
                <ProfileFaceLink person={item.actor} name={personName(item.actor)}>
                  <Face person={item.actor} size={28} />
                </ProfileFaceLink>
                <span className="min-w-0 flex-1 text-[13px] text-zinc-300">
                  <span className="font-medium text-white">{personHandle(item.actor, personName(item.actor))}</span>
                  {' · '}{teamPermCopy(t, item.perm).title}
                </span>
                <time className="flex-shrink-0 text-[12px] text-zinc-500">{new Date(item.at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}</time>
              </li>
            ))}
          </ul>
        )
      )}
    </section>
  );
}

/** Inside a team session: what you may do on this account, and the way back. */
function ActingView({ overview }: { overview: TeamOverview }) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const acting = overview.acting!;
  const perms = acting.perms;
  const [leaving, setLeaving] = useState(false);

  const back = async () => {
    setLeaving(true);
    try {
      const { switchBackFromTeam } = await import('@/lib/team-session');
      const ok = auth?.switchToProfile ? await switchBackFromTeam(auth.switchToProfile) : false;
      if (!ok) auth?.openLoginModal?.({ intent: 'add-profile' });
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div data-team-acting className="flex items-center gap-3">
        <Face person={acting.owner} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-medium text-white">
            {t('teamAccess.actingTitle', 'You are helping run @{{owner}}', { owner: acting.owner.username || '' })}
          </span>
          <span className="block truncate text-[13px] text-zinc-400">
            {t('teamAccess.actingAs', 'Signed in as @{{me}}', { me: acting.actor.username || '' })}
          </span>
        </span>
        <Button type="button" className={SETTINGS_CONTROL_CLASS} onClick={() => void back()} loading={leaving} disabled={leaving}>
          {t('teamAccess.switchBack', 'Switch back')}
        </Button>
      </div>
      <section>
        <h3 className={SETTINGS_HEADING_CLASS}>{t('teamAccess.youCan', 'What you can do here')}</h3>
        <ul className="divide-y divide-white/[0.06]">
          {TEAM_PERMS.map((perm) => {
            const on = perms?.[perm] === true;
            return (
              <li key={perm} data-team-can={perm} className="flex items-center gap-3 py-2">
                <span className={cn('flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full', on ? 'bg-white/[0.12] text-white' : 'text-zinc-500')}>
                  {on ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                </span>
                <span className={cn('text-sm', on ? 'text-white' : 'text-zinc-400')}>{teamPermCopy(t, perm).title}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-[13px] text-zinc-400">{t('teamAccess.ownerOnly', 'Wallet, sign-in and account settings stay with the owner.')}</p>
      </section>
      <DraftsSection canApprove={!!perms?.approve} canWrite={!!(perms?.drafts || perms?.post)} />
    </div>
  );
}

export function TeamSettings({ preview }: { preview?: TeamOverview } = {}) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: TEAM_QUERY_KEY, queryFn: getTeam, staleTime: 15_000, enabled: !preview });
  const overview = preview ?? query.data;
  const [busy, setBusy] = useState<string | null>(null);
  const setOverview = (next: TeamOverview) => queryClient.setQueryData(TEAM_QUERY_KEY, next);

  const invites = useMemo(() => overview?.teams.filter((m) => m.status === 'invited') ?? [], [overview]);
  const teams = useMemo(() => overview?.teams.filter((m) => m.status === 'active') ?? [], [overview]);

  const respond = async (owner: string, accept: boolean) => {
    setBusy(owner);
    try {
      setOverview(await respondTeamInvite(owner, accept));
    } catch (error) {
      toast.error(errorText(error, t('teamAccess.saveFailed', "Couldn't save that. Try again.")));
    } finally {
      setBusy(null);
    }
  };

  const open = async (owner: string) => {
    setBusy(owner);
    try {
      const { switchIntoTeam } = await import('@/lib/team-session');
      if (!auth?.switchToProfile) return;
      await switchIntoTeam(owner, { address: auth.user?.address, username: auth.user?.username }, auth.switchToProfile);
    } catch (error) {
      toast.error(errorText(error, t('teamAccess.openFailed', "Couldn't open that account. Try again.")));
      setBusy(null);
    }
  };

  const leave = async (owner: string) => {
    setBusy(owner);
    try {
      setOverview(await leaveTeam(owner));
    } catch (error) {
      toast.error(errorText(error, t('teamAccess.saveFailed', "Couldn't save that. Try again.")));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div data-setting-anchor="team" className="space-y-6">
      <div className="mb-6 flex items-center gap-3">
        <TeamIcon className="h-5 w-5 text-zinc-400" />
        <h2 className="text-lg font-semibold text-white">{t('teamAccess.title', 'Team')}</h2>
      </div>

      {!overview ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-zinc-800/60" />)}
        </div>
      ) : overview.acting ? (
        <ActingView overview={overview} />
      ) : (
        <>
          <p className="text-sm text-zinc-400">
            {t('teamAccess.intro', 'Let people help run your account without sharing your login.')}
          </p>

          {invites.length > 0 && (
            <section data-team-invites>
              <h3 className={SETTINGS_HEADING_CLASS}>{t('teamAccess.invitesHeading', 'Invites for you')}</h3>
              <div className="space-y-2">
                {invites.map((invite) => (
                  <div key={invite.owner.address} className="flex items-center gap-3 py-1">
                    <ProfileFaceLink person={invite.owner} name={personName(invite.owner)}>
                      <Face person={invite.owner} />
                    </ProfileFaceLink>
                    <PersonLine person={invite.owner} extra={roleCopy(t, invite.role).title} />
                    <Button type="button" variant="secondary" className={SETTINGS_CONTROL_CLASS} disabled={busy === invite.owner.address} onClick={() => void respond(invite.owner.address, false)}>
                      {t('teamAccess.decline', 'Decline')}
                    </Button>
                    <Button type="button" className="h-9 rounded-xl" disabled={busy === invite.owner.address} onClick={() => void respond(invite.owner.address, true)}>
                      {t('teamAccess.accept', 'Accept')}
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section data-team-members>
            <h3 className={SETTINGS_HEADING_CLASS}>{t('teamAccess.yourTeam', 'People helping you')}</h3>
            <div className="space-y-2">
              {overview.members.map((member) => (
                <MemberCard key={member.address} member={member} onSaved={setOverview} />
              ))}
            </div>
            <div className={cn(overview.members.length > 0 && 'mt-4')}>
              <InviteForm overview={overview} onSaved={setOverview} />
            </div>
          </section>

          {(overview.pendingDrafts > 0 || overview.members.some((m) => m.perms.drafts)) && <DraftsSection canApprove canWrite={false} />}

          {teams.length > 0 && (
            <section data-team-teams>
              <h3 className={SETTINGS_HEADING_CLASS}>{t('teamAccess.teamsHeading', 'Accounts you help run')}</h3>
              <div className="divide-y divide-white/10">
                {teams.map((team) => (
                  <div key={team.owner.address} onClick={busy ? undefined : () => void open(team.owner.address)} className="flex cursor-pointer items-center gap-3 py-3">
                    <Face person={team.owner} />
                    <PersonLine person={team.owner} extra={roleCopy(t, team.role).title} />
                    <Button type="button" variant="secondary" className={cn(SETTINGS_CONTROL_CLASS, 'text-red-300')} disabled={busy === team.owner.address} onClick={(e) => { e.stopPropagation(); void leave(team.owner.address); }}>
                      {t('teamAccess.leave', 'Leave')}
                    </Button>
                    <Button type="button" className="h-9 rounded-xl" loading={busy === team.owner.address} disabled={busy === team.owner.address} onClick={(e) => { e.stopPropagation(); void open(team.owner.address); }}>
                      {t('teamAccess.open', 'Open')}
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {overview.members.length > 0 && <ActivitySection />}
        </>
      )}
    </div>
  );
}
