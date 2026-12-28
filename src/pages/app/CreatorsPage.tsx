import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft, draftIdentity } from '@/hooks/use-surface-draft';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import ArrowLeft from "@/components/ui/cut-icons/back";


export default function CreatorsPage() {
  const { t: _copy } = _useCopy();
  return (
    <>
      <SEOHead title={_copy("copy.9ae6de224302", { defaultValue: "Become a Creator" })} description={_copy("copy.a39091f6acf5", { defaultValue: "Apply to become a creator on Riftn, the open source, censorship resistant media platform." })} url="https://riftn.com/creators" />
      <CreatorsPageInner />
    </>
  );
}

function CreatorsPageInner() {
  const { t: _copy } = _useCopy();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useSurfaceDraft("src/pages/app/CreatorsPage.tsx:formData", {
    x_username: '',
    youtube_username: '',
    twitch_username: '',
    instagram_username: '',
    tiktok_username: '',
    total_follower_reach: '',
    other_socials: '',
    email: '',
    expected_compensation: '',
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.email || !formData.total_follower_reach || !formData.expected_compensation) {
      toast.error(t('creators.fillRequired', 'Fill in the required fields'));
      return;
    }

    setIsSubmitting(true);
    
    try {
      // The table has no tiktok_username column — fold it into other_socials
      // so the answer isn't silently dropped.
      const tiktok = formData.tiktok_username.trim();
      const otherSocials = [
        tiktok ? `TikTok: ${tiktok}` : null,
        formData.other_socials.trim() || null,
      ].filter(Boolean).join(' | ');

      const { error } = await supabase
        .from('creator_applications')
        .insert({
          x_username: formData.x_username.trim() || null,
          youtube_username: formData.youtube_username.trim() || null,
          twitch_username: formData.twitch_username.trim() || null,
          instagram_username: formData.instagram_username.trim() || null,
          total_follower_reach: formData.total_follower_reach.trim(),
          other_socials: otherSocials || null,
          email: formData.email.trim(),
          expected_compensation: formData.expected_compensation.trim(),
        });

      if (error) throw error;

      toast.success(t('creators.submitted', 'Application sent.'));
      setFormData({
        x_username: '',
        youtube_username: '',
        twitch_username: '',
        instagram_username: '',
        tiktok_username: '',
        total_follower_reach: '',
        other_socials: '',
        email: '',
        expected_compensation: '',
      });
    } catch (error) {
      console.error('Error submitting application:', error);
      toast.error(t('creators.failedSubmit', 'Couldn\'t send it. Try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const field = (name: keyof typeof formData, label: string, placeholder?: string, required?: boolean) => (
    <div className="space-y-1.5">
      <Label htmlFor={name} className="text-zinc-300">{label}{required && <span aria-hidden className="text-red-400"> *</span>}</Label>
      <Input id={name} name={name} placeholder={placeholder} value={formData[name]} onChange={handleChange} required={required} className="border-white/10 bg-white/[0.05]" />
    </div>
  );
  const handle = _copy("copy.93100fc44c0a", { defaultValue: "@username" });

  return (
    <div data-glass-page className="min-h-screen bg-black text-white">
      <div data-edge-sections className="mx-auto max-w-2xl px-4 py-8">
        <div data-scene-pane className="mb-4 flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate('/')} aria-label={t('common.back', { defaultValue: 'Back' })} className="-ml-2 rounded-xl text-white">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold">{t('creators.title', 'Creator application')}</h1>
        </div>

        <PageSection>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {field('x_username', t('creators.xUsername', 'X'), handle)}
            {field('youtube_username', t('creators.youtubeUsername', 'YouTube'), _copy("copy.1a00975a0ac1", { defaultValue: "@channel" }))}
            {field('twitch_username', t('creators.twitchUsername', 'Twitch'), handle)}
            {field('instagram_username', t('creators.instagramUsername', 'Instagram'), handle)}
            {field('tiktok_username', t('creators.tiktokUsername', 'TikTok'), handle)}
            {field('other_socials', t('creators.otherSocials', 'Other socials'))}
            {field('total_follower_reach', t('creators.totalFollowerReach', 'Total followers'), t('creators.followerReachPlaceholder', '500K'), true)}
            {field('expected_compensation', t('creators.expectedCompensation', 'Expected pay'), t('creators.compensationPlaceholder', '$100/month'), true)}
          </div>
          {field('email', t('creators.emailOrTelegram', 'Email or Telegram'), t('creators.emailPlaceholder', 'you@example.com or @username'), true)}
          <Button type="submit" loading={isSubmitting} disabled={isSubmitting} className="w-full">
            {t('creators.submitApplication', 'Send application')}
          </Button>
        </form>
        </PageSection>
      </div>
    </div>
  );
}
