import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { useDraftState } from '@/hooks/use-draft-state';
import { nextWeek, roomLabels } from '@/lib/community-extras';
import { datedTime, eventPreset, eventTime, restoreEvent, savePreset, type EventPreset } from '@/lib/event-presets';
import { useState } from 'react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { X, CalendarIcon, Loader2, Globe } from "lucide-react";
import Lock from "@/components/ui/cut-icons/privacy";

import { shortDay } from '@/lib/short-date';
import { cn } from '@/lib/utils';
import { useCreateEvent } from '@/hooks/use-events';
import { useAuth } from '@/contexts/AuthContext';
import { GLASS_STYLES } from '@/constants/app.constants';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';
import dehubCoin from '@/assets/dehub-coin.png';
import { toast } from 'sonner';
import { EventCoverPicker } from './EventCoverPicker';
import { uploadEventCover } from './event-cover';
import { EventReminderFields } from './EventReminderFields';
import { DEFAULT_REMINDERS, inTime, saveReminders, type ReminderAudience } from '@/lib/event-reminders';

interface CreateEventDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  communityId?: string;
}

export function CreateEventDrawer({ open, onOpenChange, communityId }: CreateEventDrawerProps) {
  const { t: _copy } = _useCopy();
  const { walletAddress, user } = useAuth();
  const createEvent = useCreateEvent();
  const { t, i18n } = useTranslation();
  const labels = roomLabels(i18n.language);
  const [presets, setPresets] = useDraftState<EventPreset[]>('event-presets:' + (communityId ?? 'global'), []);

  const [title, setTitle] = useSurfaceDraft("components/app/events/CreateEventDrawer.tsx:title", '', communityId ?? "global");
  const [description, setDescription] = useSurfaceDraft("components/app/events/CreateEventDrawer.tsx:description", '', communityId ?? "global");
  const [location, setLocation] = useSurfaceDraft("components/app/events/CreateEventDrawer.tsx:location", '', communityId ?? "global");
  const [startDate, setStartDate] = useState<Date>();
  const [startTime, setStartTime] = useSurfaceDraft("components/app/events/CreateEventDrawer.tsx:startTime", '19:00', communityId ?? "global");
  const [endDate, setEndDate] = useState<Date>();
  const [endTime, setEndTime] = useSurfaceDraft("components/app/events/CreateEventDrawer.tsx:endTime", '21:00', communityId ?? "global");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [hasGateFee, setHasGateFee] = useState(false);
  const [gateFee, setGateFee] = useSurfaceDraft("components/app/events/CreateEventDrawer.tsx:gateFee", '', communityId ?? "global");
  const [isPrivate, setIsPrivate] = useState(false);
  const [remindMinutes, setRemindMinutes] = useState<number[]>(DEFAULT_REMINDERS);
  const [remindWho, setRemindWho] = useState<ReminderAudience>('going');
  const localStart = datedTime(startDate, startTime);
  const localEnd = datedTime(endDate, endTime);
  const preset = localStart && (!endDate || localEnd) && !isPrivate && !hasGateFee
    ? eventPreset(title, description, location, localStart, localEnd) : null;
  const busy = uploading || createEvent.isPending;
  const canLoad = !title && !location && !description && !busy;
  const loadPreset = (item: EventPreset) => {
    if (!canLoad) return;
    const when = restoreEvent(item, startDate);
    setTitle(item.title);
    setLocation(item.location);
    setDescription(item.description);
    setStartDate(when.start);
    setStartTime(eventTime(when.start));
    setEndDate(when.end ?? undefined);
    if (when.end) setEndTime(eventTime(when.end));
  };

  const handleCoverPick = (file: File) => {
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleCoverRemove = () => {
    setCoverFile(null);
    setCoverPreview(null);
  };

  const handleSubmit = async () => {
    if (!title.trim() || !startDate || !walletAddress || !localStart || (endDate && (!localEnd || localEnd <= localStart))) return;

    let cover_image_url: string | undefined;

    if (coverFile) {
      setUploading(true);
      try {
        cover_image_url = await uploadEventCover(coverFile);
      } catch {
        // Keep the form open with the picture, so it can be swapped or removed.
        toast.error(t('events.coverUploadFailed'));
        return;
      } finally {
        setUploading(false);
      }
    }

    const [sh, sm] = startTime.split(':').map(Number);
    const startsAt = new Date(startDate);
    startsAt.setHours(sh, sm, 0, 0);

    let ends_at: string | undefined;
    if (endDate) {
      const [eh, em] = endTime.split(':').map(Number);
      const endsAt = new Date(endDate);
      endsAt.setHours(eh, em, 0, 0);
      ends_at = endsAt.toISOString();
    }

    const feeAmount = hasGateFee && gateFee ? parseFloat(gateFee) : 0;

    createEvent.mutate(
      {
        title: title.trim(),
        description: description.trim() || undefined,
        location: location.trim() || undefined,
        starts_at: startsAt.toISOString(),
        ends_at,
        cover_image_url,
        community_id: communityId,
        creator_username: user?.username ?? undefined,
        creator_avatar: user?.avatarImageUrl ?? user?.avatarUrl ?? undefined,
        gate_fee: feeAmount > 0 ? feeAmount : undefined,
        is_private: isPrivate || undefined,
      },
      {
        onSuccess: (created) => {
          const minutes = remindMinutes.filter((m) => inTime(startsAt, m));
          if (created?.id && minutes.length) {
            saveReminders(created.id, walletAddress, minutes, remindWho).catch(() => {
              toast.error(t('events.remindersNotSaved', 'The reminders were not saved. Set them again under Edit.'));
            });
          }
          setRemindMinutes(DEFAULT_REMINDERS);
          setRemindWho('going');
          onOpenChange(false);
          setTitle.complete(title, '');
          setDescription.complete(description, '');
          setLocation.complete(location, '');
          setStartDate(undefined);
          setEndDate(undefined);
          setCoverFile(null);
          setCoverPreview(null);
          setHasGateFee(false);
          setGateFee.complete(gateFee, '');
          setIsPrivate(false);
        },
      }
    );
  };

  // No reminder can go out for an event that already started.
  const startPassed = !!localStart && localStart.getTime() <= Date.now();
  const isValid = title.trim().length > 0 && !!localStart && !startPassed && (!endDate || (!!localEnd && localEnd > localStart));

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="max-h-[90dvh]">
        <DrawerHeader>
          <DrawerTitle className="text-white">{t('events.createEvent')}</DrawerTitle>
        </DrawerHeader>

        <div className="px-4 pb-6 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap gap-2 items-center">
            {presets.length > 0 && <span className="w-full text-xs text-zinc-400">{labels.local}</span>}
            {presets.map(item => (
              <div key={item.title} className="inline-flex max-w-full items-center rounded-xl bg-white/5">
                <button type="button" className="truncate py-2 px-3 text-xs text-white disabled:opacity-50"
                  disabled={!canLoad} onClick={() => loadPreset(item)} title={labels.use}>{item.title}</button>
                <button type="button" className="py-2 px-3 text-zinc-400" aria-label={labels.remove + ' ' + item.title}
                  onClick={() => setPresets(rows => rows.filter(row => row.title !== item.title))}><X data-item-x className="h-3.5 w-3.5 shrink-0" aria-hidden /></button>
              </div>
            ))}
            {preset && <Button type="button" variant="outline" size="sm" disabled={busy || (presets.length >= 8 && !presets.some(p => p.title === preset.title))}
              onClick={() => setPresets(rows => savePreset(rows, preset))}>{labels.save}</Button>}
            {startDate && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => {
              setStartDate(nextWeek(startDate));
              if (endDate) setEndDate(nextWeek(endDate));
            }}>{labels.week}</Button>}
          </div>
          {/* Cover Image */}
          <EventCoverPicker
            preview={coverPreview}
            onPick={handleCoverPick}
            onRemove={handleCoverRemove}
            disabled={uploading || createEvent.isPending}
          />

          {/* Title */}
          <div>
            <Label className="text-zinc-400 text-xs">{t('events.eventName')}</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('events.eventNamePlaceholder')}
              className="mt-1 bg-white/5 border-white/10 text-white"
              maxLength={120}
            />
          </div>

          {/* Start Date + Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-zinc-400 text-xs">{t('events.startDate')}</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    data-picker-field
                    className={cn(
                      'w-full mt-1 justify-start text-left font-normal bg-white/5 border-white/10 text-white',
                      !startDate && 'text-zinc-500'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {startDate ? shortDay(startDate) : t('events.pickDate')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className={cn('w-auto p-0', GLASS_STYLES.popover)} align="start">
                  <Calendar
                    mode="single"
                    selected={startDate}
                    onSelect={setStartDate}
                    disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <Label className="text-zinc-400 text-xs">{t('events.startTime')}</Label>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 bg-white/5 border-white/10 text-white"
              />
            </div>
          </div>

          {startPassed && <p role="alert" className="!mt-2 text-xs text-red-400">{t('whenSheet.tooSoon', 'Pick a time in the future.')}</p>}

          {/* End Date + Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-zinc-400 text-xs">{t('events.endDate')}</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    data-picker-field
                    className={cn(
                      'w-full mt-1 justify-start text-left font-normal bg-white/5 border-white/10 text-white',
                      !endDate && 'text-zinc-500'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {endDate ? shortDay(endDate) : t('events.optional')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className={cn('w-auto p-0', GLASS_STYLES.popover)} align="start">
                  <Calendar
                    mode="single"
                    selected={endDate}
                    onSelect={setEndDate}
                    disabled={(date) => date < (startDate ?? new Date())}
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <Label className="text-zinc-400 text-xs">{t('events.endTime')}</Label>
              <Input
                type="time"
                value={endDate ? endTime : ''}
                disabled={!endDate}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 bg-white/5 border-white/10 text-white"
              />
            </div>
          </div>

          {/* Location */}
          <div>
            <Label className="text-zinc-400 text-xs">{t('events.location')}</Label>
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t('events.locationPlaceholder')}
              className="mt-1 bg-white/5 border-white/10 text-white"
              maxLength={200}
            />
          </div>

          {/* Description */}
          <div>
            <Label className="text-zinc-400 text-xs">{t('events.description')}</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('events.descriptionPlaceholder')}
              className="mt-1 bg-white/5 border-white/10 text-white min-h-[80px] resize-none"
              maxLength={2000}
            />
          </div>

          <EventReminderFields minutes={remindMinutes} onMinutes={setRemindMinutes} who={remindWho} onWho={setRemindWho}
            startsAt={localStart} hasCommunity={!!communityId} />

          {/* Event Type: Private */}
          <div className="border-t border-white/10 pt-4 first:border-t-0 first:pt-0">
            <label className="flex items-center justify-between cursor-pointer">
              <div className="flex items-center gap-2">
                {isPrivate ? (
                  <Lock className="w-4 h-4 text-zinc-400" />
                ) : (
                  <Globe className="w-4 h-4 text-zinc-400" />
                )}
                <div>
                  <span className="text-sm font-medium text-white">{t('events.privateEvent')}</span>
                  <p className="text-xs text-zinc-500">{t('events.privateEventHint')}</p>
                </div>
              </div>
              <Switch checked={isPrivate} onCheckedChange={setIsPrivate} />
            </label>
          </div>

          {/* Gate Fee */}
          <div className="border-t border-white/10 pt-4 first:border-t-0 first:pt-0 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <div className="flex items-center gap-2">
                <img src={dehubCoin} alt={_copy("copy.7ae57d9d0e8c", { defaultValue: "Coins" })} className="w-5 h-5" />
                <span className="text-sm font-medium text-white">{t('events.chargeEntryFee')}</span>
              </div>
              <Switch checked={hasGateFee} onCheckedChange={setHasGateFee} />
            </label>
            {hasGateFee && (
              <Input
                type="number"
                min="1"
                step="1"
                value={gateFee}
                onChange={(e) => setGateFee(e.target.value)}
                placeholder={t('events.amount')}
                className="bg-white/5 border-white/10 text-white"
              />
            )}
          </div>

          <Button
            onClick={handleSubmit}
            disabled={!isValid || createEvent.isPending || uploading}
            className="w-full"
          >
            {(createEvent.isPending || uploading) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {t('events.createEvent')}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
