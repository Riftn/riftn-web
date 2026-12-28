/**
 * The bell beside Following on a profile: every post and live, lives only
 * (what a follow has always meant), or nothing. Only you see your bell.
 */
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, BellRing, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { getCreatorBell, setCreatorBell, type CreatorBell } from '@/lib/api/dehub';

const ICONS = { all: BellRing, live: Bell, off: BellOff } as const;

export function ProfileBellButton({ address, name }: { address: string; name?: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const key = ['creator-bell', address.toLowerCase()];
  const { data, isLoadingError } = useQuery({ queryKey: key, queryFn: () => getCreatorBell(address), staleTime: 60_000, retry: false });
  const bell: CreatorBell = data ?? 'live';

  const save = useMutation({
    mutationFn: (mode: CreatorBell) => setCreatorBell(address, mode),
    onMutate: async (mode) => {
      const before = queryClient.getQueryData<CreatorBell | null>(key);
      queryClient.setQueryData(key, mode);
      return { before };
    },
    onError: (_err, _mode, ctx) => {
      queryClient.setQueryData(key, ctx?.before ?? null);
      toast.error(t('profile.bell.failed', "Couldn't change notifications. Try again."));
    },
    onSuccess: (mode) => {
      const who = name || t('copy.c48cabf53e9c', 'this creator');
      toast.success(
        mode === 'all'
          ? t('profile.bell.allToast', { name: who, defaultValue: "You'll get every post and live from {{name}}." })
          : mode === 'live'
            ? t('profile.bell.liveToast', { name: who, defaultValue: "You'll only hear when {{name}} goes live." })
            : t('profile.bell.offToast', { name: who, defaultValue: 'Notifications from {{name}} are off.' }),
      );
    },
  });

  const options: { mode: CreatorBell; label: string }[] = [
    { mode: 'all', label: t('profile.bell.all', 'All posts and lives') },
    { mode: 'live', label: t('profile.bell.live', 'Lives only') },
    { mode: 'off', label: t('profile.bell.off', 'Off') },
  ];
  const Icon = ICONS[bell];
  // Until the server knows bells, show nothing rather than a bell that can't save.
  if (isLoadingError) return null;

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="glass"
          className="rounded-xl px-2.5"
          data-profile-bell={bell}
          aria-label={t('profile.bell.label', 'Post notifications')}
          disabled={save.isPending}
        >
          <Icon className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[220px] bg-black/80 backdrop-blur-[24px] border-white/10 text-white">
        {options.map(({ mode, label }) => {
          const ItemIcon = ICONS[mode];
          return (
            <DropdownMenuItem key={mode} className="gap-2.5" onSelect={() => { if (mode !== bell) save.mutate(mode); }}>
              <ItemIcon className="w-4 h-4" />
              <span className="flex-1">{label}</span>
              {mode === bell && <Check className="w-4 h-4" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
