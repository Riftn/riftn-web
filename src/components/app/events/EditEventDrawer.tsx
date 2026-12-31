import { useDraftState } from '@/hooks/use-draft-state';
import { useTranslation } from 'react-i18next';
/**
 * EditEventDrawer
 * ================
 * Allows event creators to edit picture, name, dates, location, and description.
 */

import { useState, useEffect } from 'react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarIcon } from 'lucide-react';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { format } from 'date-fns';
import { shortDay } from '@/lib/short-date';
import { cn } from '@/lib/utils';
import { GLASS_STYLES } from '@/constants/app.constants';
import { useUpdateEvent } from '@/hooks/use-events';
import type { CommunityEvent } from '@/hooks/use-events';
import { toast } from 'sonner';
import { EventCoverPicker } from './EventCoverPicker';
import { uploadEventCover } from './event-cover';
import { EventReminderFields } from './EventReminderFields';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { datedTime } from '@/lib/event-presets';
import { eventRemindersKey, useEventReminders } from '@/hooks/use-event-reminders';
import { inTime, saveReminders, type ReminderAudience } from '@/lib/event-reminders';

interface EditEventDrawerProps {
  event: CommunityEvent;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditEventDrawer({ event, open, onOpenChange }: EditEventDrawerProps) {
  const { t } = useTranslation();
  const updateEvent = useUpdateEvent();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const reminders = useEventReminders(event.id, open);
  // null = as saved.
  const [remind, setRemind] = useState<{ minutes: number[]; who: ReminderAudience } | null>(null);
  const reminding = remind ?? (reminders.data ? { minutes: reminders.data.minutes, who: reminders.data.who } : null);

  const [title, setTitle] = useDraftState(`form:src/components/app/events/EditEventDrawer.tsx:title:${event.id}`, event.title);
  const [description, setDescription] = useDraftState(`form:src/components/app/events/EditEventDrawer.tsx:description:${event.id}`, event.description || '');
  const [location, setLocation] = useDraftState(`form:src/components/app/events/EditEventDrawer.tsx:location:${event.id}`, event.location || '');
  const [startDate, setStartDate] = useState<Date>(new Date(event.starts_at));
  const [startTime, setStartTime] = useDraftState(`form:src/components/app/events/EditEventDrawer.tsx:startTime:${event.id}`, format(new Date(event.starts_at), 'HH:mm'));
  const [endDate, setEndDate] = useState<Date | undefined>(
    event.ends_at ? new Date(event.ends_at) : undefined
  );
  const [endTime, setEndTime] = useDraftState(`form:src/components/app/events/EditEventDrawer.tsx:endTime:${event.id}`, 
    event.ends_at ? format(new Date(event.ends_at), 'HH:mm') : '21:00'
  );

  // undefined = keep the saved picture, null = remove it.
  const [coverFile, setCoverFile] = useState<File | null | undefined>(undefined);
  const [coverPreview, setCoverPreview] = useState<string | null>(event.cover_image_url);
  const [uploading, setUploading] = useState(false);

  // Reset form when event changes
  useEffect(() => {
    setCoverFile(undefined);
    setCoverPreview(event.cover_image_url);
    setTitle.initialize(event.title);
    setDescription.initialize(event.description || '');
    setLocation.initialize(event.location || '');
    setStartDate(new Date(event.starts_at));
    setStartTime.initialize(format(new Date(event.starts_at), 'HH:mm'));
    setEndDate(event.ends_at ? new Date(event.ends_at) : undefined);
    setEndTime.initialize(event.ends_at ? format(new Date(event.ends_at), 'HH:mm') : '21:00');
  }, [event, setDescription, setEndTime, setLocation, setStartTime, setTitle]);

  const handleSubmit = async () => {
    if (!title.trim()) return;

    let cover_image_url: string | null | undefined;
    if (coverFile) {
      setUploading(true);
      try {
        cover_image_url = await uploadEventCover(coverFile);
      } catch {
        toast.error(t('events.coverUploadFailed'));
        return;
      } finally {
        setUploading(false);
      }
    } else if (coverFile === null) {
      cover_image_url = null;
    }

    const [sh, sm] = startTime.split(':').map(Number);
    const startsAt = new Date(startDate);
    startsAt.setHours(sh, sm, 0, 0);

    let ends_at: string | null = null;
    if (endDate) {
      const [eh, em] = endTime.split(':').map(Number);
      const endsAt = new Date(endDate);
      endsAt.setHours(eh, em, 0, 0);
      ends_at = endsAt.toISOString();
    }

    updateEvent.mutate(
      {
        eventId: event.id,
        updates: {
          title: title.trim(),
          description: description.trim() || null,
          location: location.trim() || null,
          starts_at: startsAt.toISOString(),
          ends_at,
          ...(cover_image_url !== undefined ? { cover_image_url } : {}),
        },
      },
      {
        onSuccess: () => {
          if (remind && walletAddress) {
            saveReminders(event.id, walletAddress, remind.minutes.filter((m) => inTime(startsAt, m)), remind.who)
              .then((next) => queryClient.setQueryData(eventRemindersKey(event.id), next))
              .catch(() => toast.error(t('events.remindersNotSaved', 'The reminders were not saved. Set them again under Edit.')));
          }
          setTitle.complete(title, title); setDescription.complete(description, description); setLocation.complete(location, location); setStartTime.complete(startTime, startTime); setEndTime.complete(endTime, endTime); onOpenChange(false); },
      }
    );
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="max-h-[90dvh]">
        <DrawerHeader className="pr-12">
          <DrawerTitle className="text-white">{t('events.editEvent')}</DrawerTitle>
        </DrawerHeader>

        <div className="px-4 pb-6 space-y-4 overflow-y-auto">
          <EventCoverPicker
            preview={coverPreview}
            onPick={(file) => { setCoverFile(file); setCoverPreview(URL.createObjectURL(file)); }}
            onRemove={() => { setCoverFile(null); setCoverPreview(null); }}
            disabled={uploading || updateEvent.isPending}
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
                    className="w-full mt-1 justify-start text-left font-normal bg-white/5 border-white/10 text-white"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {shortDay(startDate)}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className={cn('w-auto p-0', GLASS_STYLES.popover)} align="start">
                  <Calendar
                    mode="single"
                    selected={startDate}
                    onSelect={(d) => d && setStartDate(d)}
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
                    disabled={(date) => date < startDate}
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

          {reminding && (
            <EventReminderFields minutes={reminding.minutes} who={reminding.who} startsAt={datedTime(startDate, startTime)}
              hasCommunity={!!event.community_id}
              onMinutes={(minutes) => setRemind({ ...reminding, minutes })} onWho={(who) => setRemind({ ...reminding, who })} />
          )}

          <div className="flex gap-3">
            <KitButton variant="quiet" className="flex-1" onClick={() => onOpenChange(false)}>
              {t('events.cancel')}
            </KitButton>
            <KitButton
              className="flex-1"
              onClick={handleSubmit}
              disabled={!title.trim() || updateEvent.isPending || uploading}
            >
              {(updateEvent.isPending || uploading) && <ButtonLoader />}
              {t('events.saveChanges')}
            </KitButton>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
