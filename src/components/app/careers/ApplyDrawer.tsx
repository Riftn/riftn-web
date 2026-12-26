/** Apply for one job with your Riftn account. */
import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { useDraftState } from '@/hooks/use-draft-state';
import { applyToJob, type Job } from '@/lib/api/dehub/careers';
import { careersError } from '@/lib/careers';
import { Field } from './CareersParts';

const EMPTY = { name: '', message: '', link: '' };

export function ApplyDrawer({ job, companyName, onClose }: { job: Job; companyName: string; onClose: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(true);
  const [form, setForm] = useDraftState(`careers:apply:${job.id}`, EMPTY);
  const link = form.link.trim() && !/^https?:\/\//i.test(form.link.trim()) ? `https://${form.link.trim()}` : form.link.trim();
  const ready = form.name.trim().length >= 2 && form.message.trim().length >= 10;
  const send = useMutation({
    mutationFn: () => applyToJob(job.id, { name: form.name.trim(), message: form.message.trim(), link }),
    onSuccess: () => {
      setForm.complete(form, EMPTY);
      void queryClient.invalidateQueries({ queryKey: ['careers', 'applied'] });
      toast.success(t('careers.applySent', { defaultValue: 'Sent to {{company}}. They will message you here on Riftn.', company: companyName }));
      setOpen(false);
    },
    onError: (error) => toast.error(careersError(t, error)),
  });
  const submit = (event: FormEvent) => { event.preventDefault(); if (ready && !send.isPending) send.mutate(); };

  return (
    <Drawer open={open} onOpenChange={setOpen} onAnimationEnd={(isOpen) => { if (!isOpen) onClose(); }}>
      <DrawerContent column glass className="max-h-[88dvh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-white">{job.title}</DrawerTitle>
          <DrawerDescription className="text-white/80">{t('careers.applyIntro', { defaultValue: '{{company}} sees your name, your message and your Riftn profile.', company: companyName })}</DrawerDescription>
        </DrawerHeader>
        <form onSubmit={submit} className="careers-form text-white overflow-y-auto px-4 pb-6">
          <Field label={t('careers.fullName')}>
            <input value={form.name} maxLength={80} autoComplete="name" onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label={t('careers.applyMessage', 'Why you?')}>
            <textarea value={form.message} maxLength={2000} onChange={(event) => setForm({ ...form, message: event.target.value })} />
          </Field>
          <Field label={t('careers.applyLink', 'Your work or CV (link, optional)')}>
            <input value={form.link} maxLength={300} inputMode="url" autoCapitalize="none" placeholder="https://" onChange={(event) => setForm({ ...form, link: event.target.value })} />
          </Field>
          <p className="careers-muted">{t('careers.neverPay', 'Never pay to apply, and never send bank details or passwords.')}</p>
          <KitButton type="submit" className="w-full" disabled={!ready || send.isPending}>
            {send.isPending ? t('careers.submitting') : t('careers.sendApplication', 'Send application')}
          </KitButton>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
