/**
 * Auto-mod & bots tab
 * ===================
 * Owners and admins set the group's buy bot and auto-mod here. Everything is
 * enforced in the database (community_chat_automod trigger, buy bot tick), so
 * the same rules hold on web and in the app and cannot be skipped by a client.
 */

import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { GroupBoost } from '../GroupBoost';
import { useBoost } from '../useGroupBoost';
import { AppState } from '@/components/app/AppState';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useModerationPreview } from '@/lib/use-moderation-preview';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useGroupBotSettings,
  useUpdateGroupBotSettings,
  type GroupBotSettingsPatch,
} from '@/hooks/use-community-admin';
import type { Community, CommunityMember } from '@/hooks/use-communities';
import { spanText } from '@/lib/short-span';

export interface AutoModTabProps {
  community: Community;
  membership: CommunityMember | null | undefined;
}

/** The buy bot never posts buys under $50; admins pick any size from there up. */
const MIN_USD_FLOOR = 50;
const MIN_USD_MAX = 1_000_000;
const FLOOD_MAX_OPTIONS = [3, 5, 8, 10, 15, 20];
const FLOOD_SECONDS_OPTIONS = [5, 10, 30, 60, 120, 300];

/** One word or phrase per line or comma. */
export function parseBannedWords(text: string): string[] {
  const seen = new Set<string>();
  for (const raw of text.split(/[\n,]+/)) {
    const word = raw.trim().toLowerCase().slice(0, 60);
    if (word) seen.add(word);
  }
  return [...seen].slice(0, 500);
}

export function AutoModTab({ community }: AutoModTabProps) {
  const boost = useBoost(community.id);
  const { t, i18n } = useTranslation();
  const { data, isLoading, error } = useGroupBotSettings(community.id);
  const update = useUpdateGroupBotSettings();
  const [saving, setSaving] = useState<string | null>(null);
  const [wordsDraft, setWordsDraft] = useState('');
  const [minDraft, setMinDraft] = useState('');
  const preview = useModerationPreview(community.id, i18n?.language, parseBannedWords(wordsDraft), !!data?.automod.block_links);

  const serverWords = (data?.automod.banned_words ?? []).join('\n');
  useEffect(() => {
    setWordsDraft(serverWords);
  }, [serverWords]);

  const serverMin = data?.buy_bot.min_usd;
  useEffect(() => {
    if (serverMin != null) setMinDraft(String(Math.max(MIN_USD_FLOOR, serverMin)));
  }, [serverMin]);

  const save = (key: string, patch: GroupBotSettingsPatch, done?: string) => {
    setSaving(key);
    update.mutate(
      { communityId: community.id, patch },
      {
        onSuccess: () => toast.success(done ?? t('communities.automod.saved', { defaultValue: 'Saved' })),
        onSettled: () => setSaving(null),
      },
    );
  };

  if (isLoading) {
    return (
      <PageRowsLoading rows={5} bare className="py-2" />
    );
  }
  if (error || !data) {
    return (
      <AppState icon="lock" size="drawer" title={t('communities.automod.noAccess', { defaultValue: 'Only the owner and admins can change these settings.' })} />
    );
  }

  const { automod, buy_bot: buyBot, token } = data;
  const wordsChanged = parseBannedWords(wordsDraft).join('\n') !== serverWords;
  const spin = (key: string) =>
    saving === key ? <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin shrink-0" /> : null;

  return (
    <div className="divide-y divide-white/10 [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      {/* ── Buy bot ─────────────────────────────────────────────────────── */}
      <section>
        {!boost.active ? <GroupBoost locked id={community.id} name={community.name}/> : !token.address ? (
          <p className="text-sm text-zinc-400">
            {t('communities.buyBot.noToken', {
              defaultValue: 'Add your token to post its buys here: edit the group, then Ticker.',
            })}
          </p>
        ) : !token.supported ? (
          <p className="text-sm text-zinc-400">
            {t('communities.buyBot.unsupported', {
              defaultValue: '${{symbol}} is on a chain we can’t post buys from yet.',
              symbol: token.symbol ?? '',
            })}
          </p>
        ) : (
          <>
            <label className="flex min-h-12 cursor-pointer items-center gap-3">
              <span className="flex-1 text-white text-sm">
                {t('communities.buyBot.enabled', { defaultValue: 'Post buy alerts' })}
              </span>
              {spin('bb-enabled')}
              <Switch
                checked={buyBot.enabled}
                disabled={saving !== null}
                onCheckedChange={(next) => save('bb-enabled', { buy_bot: { enabled: next } })}
                aria-label={t('communities.buyBot.enabled', { defaultValue: 'Post buy alerts' })}
              />
            </label>
            <div className="flex min-h-12 items-center gap-3">
              <span className="flex-1 text-white text-sm">
                {t('communities.buyBot.minUsd', { defaultValue: 'Smallest buy to post' })}
              </span>
              {spin('bb-min')}
              <div className="relative w-28">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500">$</span>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={MIN_USD_FLOOR}
                  step={1}
                  value={minDraft}
                  disabled={saving !== null || !buyBot.enabled}
                  aria-label={t('communities.buyBot.minUsd', { defaultValue: 'Smallest buy to post' })}
                  className="h-9 rounded-xl border-white/10 bg-white/[0.04] pl-6 text-white text-sm"
                  onChange={(e) => setMinDraft(e.target.value.replace(/[^\d]/g, ''))}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                  onBlur={() => {
                    const n = Math.min(MIN_USD_MAX, Math.max(MIN_USD_FLOOR, Math.round(Number(minDraft) || 0)));
                    setMinDraft(String(n));
                    if (n !== buyBot.min_usd) save('bb-min', { buy_bot: { min_usd: n } });
                  }}
                />
              </div>
            </div>
          </>
        )}
      </section>

      {/* ── Auto-mod ────────────────────────────────────────────────────── */}
      <section>
        <label className="flex min-h-12 cursor-pointer items-center gap-3">
          <span className="flex-1 text-white text-sm">
            {t('communities.automod.title', { defaultValue: 'Auto-mod' })}
          </span>
          {spin('am-enabled')}
          <Switch
            checked={automod.enabled}
            disabled={saving !== null}
            onCheckedChange={(next) => save('am-enabled', { automod: { enabled: next } })}
            aria-label={t('communities.automod.title', { defaultValue: 'Auto-mod' })}
          />
        </label>

        <div className={automod.enabled ? 'space-y-0.5' : 'space-y-0.5 opacity-50 pointer-events-none'}>
          <div className="py-3">
            <span className="block text-white text-sm">
              {t('communities.automod.bannedWords', { defaultValue: 'Banned words' })}
            </span>
            <Textarea
              value={wordsDraft}
              onChange={(e) => setWordsDraft(e.target.value)}
              rows={4}
              maxLength={20000}
              placeholder={t('communities.automod.bannedWordsPlaceholder', { defaultValue: 'scam\nrug pull' })}
              className="mt-2 rounded-xl border-white/10 bg-white/5 text-white text-sm"
            />
            <div className="mt-2 flex justify-end">
              <Button
                size="sm"
                disabled={!wordsChanged || saving !== null}
                onClick={() => save('am-words', { automod: { banned_words: parseBannedWords(wordsDraft) } })}
              >
                {saving === 'am-words' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t('communities.automod.saveWords', { defaultValue: 'Save words' })}
              </Button>
            </div>
          </div>

          <label className="flex min-h-12 cursor-pointer items-center gap-3">
            <span className="min-w-0 flex-1 text-sm text-white">{t('communities.automod.blockLinks', { defaultValue: 'Block links' })}</span>
            {spin('am-links')}
            <Switch
              checked={automod.block_links}
              disabled={saving !== null}
              onCheckedChange={(next) => save('am-links', { automod: { block_links: next } })}
            />
          </label>

          <div className="space-y-2 py-3">
            <Input value={preview.sample} maxLength={1000} placeholder={preview.placeholder}
              aria-label={preview.placeholder} onChange={(e) => preview.change(e.target.value)} />
            <Button type="button" size="sm" variant="outline" disabled={preview.disabled || saving !== null}
              onClick={() => void preview.run()}>
              {preview.busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {preview.test}
            </Button>
            <p aria-live="polite" className="text-sm break-words text-zinc-300">{preview.label}</p>
          </div>

          <label className="flex min-h-12 cursor-pointer items-center gap-3">
            <span className="min-w-0 flex-1 text-sm text-white">{t('communities.automod.repeats', { defaultValue: 'Block repeated messages' })}</span>
            {spin('am-repeats')}
            <Switch
              checked={automod.block_repeats}
              disabled={saving !== null}
              onCheckedChange={(next) => save('am-repeats', { automod: { block_repeats: next } })}
            />
          </label>

          <label className="flex min-h-12 cursor-pointer items-center gap-3">
            <span className="min-w-0 flex-1 text-sm text-white">{t('communities.automod.flood', { defaultValue: 'Limit messages per person' })}</span>
            {spin('am-flood')}
            <Switch
              checked={automod.flood_enabled}
              disabled={saving !== null}
              onCheckedChange={(next) => save('am-flood', { automod: { flood_enabled: next } })}
            />
          </label>
          {automod.flood_enabled && (
            <div className="flex items-center gap-2 pb-1">
              <Select
                value={String(automod.flood_max)}
                disabled={saving !== null}
                onValueChange={(v) => save('am-flood', { automod: { flood_max: Number(v) } })}
              >
                <SelectTrigger className="h-9 w-32 rounded-xl border-white/10 bg-white/5 text-white text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[...new Set([...FLOOD_MAX_OPTIONS, automod.flood_max])].sort((a, b) => a - b).map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {t('communities.automod.floodMax', { defaultValue: '{{count}} messages', count: n })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-zinc-500 text-xs">{t('communities.automod.every', { defaultValue: 'every' })}</span>
              <Select
                value={String(automod.flood_seconds)}
                disabled={saving !== null}
                onValueChange={(v) => save('am-flood', { automod: { flood_seconds: Number(v) } })}
              >
                <SelectTrigger className="h-9 w-28 rounded-xl border-white/10 bg-white/5 text-white text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[...new Set([...FLOOD_SECONDS_OPTIONS, automod.flood_seconds])].sort((a, b) => a - b).map((s) => (
                    <SelectItem key={s} value={String(s)}>
                      {s >= 60 ? spanText({ minute: s / 60 }, { roomy: true }) : spanText({ second: s })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
