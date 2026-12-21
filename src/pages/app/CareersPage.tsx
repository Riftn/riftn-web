import { useTranslation as _useCopy } from 'react-i18next';
import { useDraftState } from '@/hooks/use-draft-state';
/**
 * Careers Page (In-App)
 * =====================
 * Native-feeling careers page rendered inside the app layout
 * with persistent sidebars. Reuses job listing content from
 * the standalone JobsPage but adapted for the middle panel.
 */

import { BrandIcon } from '@/components/app/war/WarHudIcon';
import { useState } from 'react';
import { useMatch, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { PageBody, PageIsland } from '@/components/app/page-kit/PageKit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Clock, DollarSign, Loader2, ChevronUp, Target, Handshake, Globe, TrendingUp, Heart, CheckCircle2 } from "lucide-react";
import Briefcase from "@/components/ui/cut-icons/bounties";
import Users from "@/components/ui/cut-icons/communities";
import MapPin from "@/components/ui/cut-icons/location";
import ExternalLink from "@/components/ui/cut-icons/open-externally";
import Megaphone from "@/components/ui/cut-icons/advertising";
import Sparkles from "@/components/ui/cut-icons/assistant";

import Send from "@/components/ui/cut-icons/send";

import careersBriefcase from '@/assets/careers-briefcase.png';

/* ─── Reusable sub-components ─── */

function Tag({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex max-w-full items-center gap-1.5 [&>svg]:shrink-0 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300">
      {icon}
      {label}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <h3 className="text-white font-semibold text-base mb-2.5">{title}</h3>
      <div className="text-zinc-300 text-sm leading-relaxed">{children}</div>
    </div>
  );
}

function BulletItem({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <li className="flex items-start gap-2.5 text-zinc-300 text-sm leading-relaxed">
      <span className="text-zinc-500 mt-0.5 shrink-0">{icon}</span>
      {text}
    </li>
  );
}

function FormField({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block space-y-2 rounded-xl focus-within:ring-2 focus-within:ring-white/80">
      <span className="block text-zinc-300 text-sm">
        {label}{required && <span className="text-red-400 ml-1">*</span>}
      </span>
      {children}
    </label>
  );
}

interface BDMFormData {
  name: string;
  email: string;
  telegram: string;
  twitter: string;
  instagram: string;
  linkedin: string;
  other_socials: string;
  past_experience: string;
  why_hire_you: string;
}

const initialBDMForm: BDMFormData = {
  name: '', email: '', telegram: '', twitter: '',
  instagram: '', linkedin: '', other_socials: '',
  past_experience: '', why_hire_you: '',
};

export default function CareersPage() {
  const { t: _copy } = _useCopy();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const heading = useMatch('/jobs') ? t('nav.careers') : t('careers.title');
  const [role, setRole] = useState<'bdm' | 'ambassador'>('bdm');
  const roles = [
    { id: 'bdm', title: t('careers.bdmTitle'), category: t('careers.bdmCategory'), Icon: Handshake },
    { id: 'ambassador', title: t('careers.ambassadorTitle'), category: t('careers.ambassadorCategory'), Icon: Megaphone },
  ] as const;
  const [bdmFormOpen, setBdmFormOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useDraftState<BDMFormData>(`form:src/pages/app/CareersPage.tsx:formData:${'application'}`, initialBDMForm);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleBDMSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim()) {
      toast.error(t('careers.nameEmailRequired'));
      return;
    }
    setIsSubmitting(true);
    try {
      const { error } = await supabase.from('job_applications').insert({
        role: 'Business Development Manager',
        name: formData.name.trim(),
        email: formData.email.trim(),
        telegram: formData.telegram.trim() || null,
        twitter: formData.twitter.trim() || null,
        instagram: formData.instagram.trim() || null,
        linkedin: formData.linkedin.trim() || null,
        other_socials: formData.other_socials.trim() || null,
        past_experience: formData.past_experience.trim() || null,
        why_hire_you: formData.why_hire_you.trim() || null,
      });
      if (error) throw error;
      toast.success(t('careers.applicationSuccess'));
      setFormData.complete(formData, initialBDMForm);
      setBdmFormOpen(false);
    } catch (error) {
      console.error('Error submitting application:', error);
      toast.error(t('careers.applicationFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen">
      {/* Canonical is /jobs — the route this page actually serves (and the one
          in the sitemap). /app/careers was never a route: it canonicalized a
          sitemapped page onto a 404. */}
      <SEOHead title={_copy("copy.90f2963ac688", { defaultValue: "Careers: Join the Riftn Team" })} description={_copy("copy.55075065cfc5", { defaultValue: "Join the team building the future of decentralized media. Explore open positions at Riftn and help shape Web3 social." })} url="https://riftn.com/jobs" jsonLd={{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'Careers at Riftn', url: 'https://riftn.com/jobs', description: _copy("copy.668281a1d0d0", { defaultValue: "Open positions at Riftn, building the future of decentralized media." }), isPartOf: { '@type': 'WebSite', name: 'Riftn', url: 'https://riftn.com' } }} />
      <h1 className="sr-only">{heading}</h1>
      <PageIsland
        icon={<BrandIcon src={careersBriefcase} alt={heading} className="w-8 h-8 object-contain" />}
        title={heading}
        subtitle={t('careers.subtitle')}
      />

      {/* Content */}
      <PageBody measure className="mx-auto [overflow-wrap:anywhere]">
        <p className="text-zinc-300 text-sm leading-relaxed px-1">
          {t('careers.intro')}
        </p>

        <div role="group" aria-label={heading} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3 py-2">
          {roles.map(({ id, title, category, Icon }) => {
            const selected = id === role;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selected}
                aria-controls="career-details"
                onClick={() => setRole(id)}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  selected ? 'border-white bg-white text-zinc-950' : 'border-white/20 bg-zinc-900 text-white hover:border-white/60'
                }`}
              >
                <Icon aria-hidden="true" className="size-6 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium opacity-80">{category}</span>
                  <span className="mt-1 block font-semibold leading-tight">{title}</span>
                </span>
                {selected && <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />}
              </button>
            );
          })}
        </div>

        <section id="career-details" aria-labelledby="career-title" data-kit-section className="border border-white/10 bg-black/40 backdrop-blur-[24px] p-5">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <h2 id="career-title" className="min-w-0 grow basis-52 text-xl font-bold text-white">
              {role === 'bdm' ? t('careers.bdmTitle') : t('careers.ambassadorTitle')}
            </h2>
            <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              {t('careers.open')}
            </span>
          </div>
          <div className="flex flex-wrap gap-2 mb-4">
            <Tag icon={<DollarSign className="w-3.5 h-3.5" />} label={role === 'bdm' ? t('careers.negotiableSalaryOTE') : t('careers.negotiableMonthly')} />
            <Tag icon={<Clock className="w-3.5 h-3.5" />} label={t('careers.flexibleHoursTag')} />
            <Tag icon={<MapPin className="w-3.5 h-3.5" />} label={t('careers.fullyRemoteTag')} />
          </div>

          {role === 'bdm' ? (
            <Button
              aria-expanded={bdmFormOpen}
              onClick={() => setBdmFormOpen(!bdmFormOpen)}
              variant="glass"
              className="w-full rounded-xl font-semibold h-auto min-h-11 whitespace-normal mb-2"
            >
              {bdmFormOpen ? (
                <>
                  <ChevronUp className="w-4 h-4 mr-2" />
                  {t('careers.closeApplication')}
                </>
              ) : (
                <>
                  <Briefcase className="w-4 h-4 mr-2" />
                  {t('careers.applyBDM')}
                </>
              )}
            </Button>
          ) : (
            <Button
              onClick={() => navigate('/creators')}
              variant="glass"
              className="w-full rounded-xl font-semibold h-auto min-h-11 whitespace-normal mb-2"
            >
              <Users className="w-4 h-4 mr-2" />
              {t('careers.applyAmbassador')}
              <ExternalLink className="w-3.5 h-3.5 ml-2 opacity-50" />
            </Button>
          )}

          {/* BDM Application Form */}
          {role === 'bdm' && bdmFormOpen && (
            <form onSubmit={handleBDMSubmit} className="border-t border-white/[0.08] pt-5 space-y-5">
              <h3 className="text-white font-semibold text-sm mb-1">{t('careers.yourApplication')}</h3>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4">
                <FormField label={t('careers.fullName')} required>
                  <Input name="name" placeholder={_copy("copy.a2dd3acadb1c", { defaultValue: "Jane Smith" })} value={formData.name} onChange={handleChange} required maxLength={100} className="bg-white/5 border-white/10 text-white rounded-xl" />
                </FormField>
                <FormField label={t('careers.email')} required>
                  <Input name="email" type="email" placeholder={_copy("copy.53e6cdc30765", { defaultValue: "you@example.com" })} value={formData.email} onChange={handleChange} required maxLength={255} className="bg-white/5 border-white/10 text-white rounded-xl" />
                </FormField>
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4">
                <FormField label={t('careers.telegram')}>
                  <Input name="telegram" placeholder={_copy("copy.93100fc44c0a", { defaultValue: "@username" })} value={formData.telegram} onChange={handleChange} maxLength={100} className="bg-white/5 border-white/10 text-white rounded-xl" />
                </FormField>
                <FormField label={t('careers.xTwitter')}>
                  <Input name="twitter" placeholder={_copy("copy.93100fc44c0a", { defaultValue: "@username" })} value={formData.twitter} onChange={handleChange} maxLength={100} className="bg-white/5 border-white/10 text-white rounded-xl" />
                </FormField>
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4">
                <FormField label={t('careers.instagram')}>
                  <Input name="instagram" placeholder={_copy("copy.93100fc44c0a", { defaultValue: "@username" })} value={formData.instagram} onChange={handleChange} maxLength={100} className="bg-white/5 border-white/10 text-white rounded-xl" />
                </FormField>
                <FormField label={t('careers.linkedin')}>
                  <Input name="linkedin" placeholder="linkedin.com/in/you" value={formData.linkedin} onChange={handleChange} maxLength={255} className="bg-white/5 border-white/10 text-white rounded-xl" />
                </FormField>
              </div>
              <FormField label={t('careers.otherSocials')}>
                <Input name="other_socials" placeholder={t('careers.otherSocialsPlaceholder')} value={formData.other_socials} onChange={handleChange} maxLength={500} className="bg-white/5 border-white/10 text-white rounded-xl" />
              </FormField>
              <FormField label={t('careers.pastExperience')}>
                <Textarea name="past_experience" placeholder={t('careers.pastExperiencePlaceholder')} value={formData.past_experience} onChange={handleChange} maxLength={2000} className="bg-white/5 border-white/10 text-white min-h-[120px] rounded-xl" />
              </FormField>
              <FormField label={t('careers.whyHireYou')}>
                <Textarea name="why_hire_you" placeholder={t('careers.whyHireYouPlaceholder')} value={formData.why_hire_you} onChange={handleChange} maxLength={2000} className="bg-white/5 border-white/10 text-white min-h-[120px] rounded-xl" />
              </FormField>
              <Button type="submit" disabled={isSubmitting} variant="glass" className="w-full h-auto min-h-12 whitespace-normal rounded-xl font-semibold">
                {isSubmitting ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{t('careers.submitting')}</>
                ) : (
                  <><Send className="w-4 h-4 mr-2" />{t('careers.submitApplication')}</>
                )}
              </Button>
            </form>
          )}

          {role === 'bdm' ? (
            <div className="mt-6">
              <Section title={t('careers.aboutTheRole')}>
                <p>{t('careers.bdmAbout')}</p>
              </Section>

              <Section title={t('careers.keyResponsibilities')}>
                <ul className="space-y-2.5">
                  <BulletItem icon={<Handshake className="w-4 h-4" />} text={t('careers.bdmResp1')} />
                  <BulletItem icon={<Target className="w-4 h-4" />} text={t('careers.bdmResp2')} />
                  <BulletItem icon={<Globe className="w-4 h-4" />} text={t('careers.bdmResp3')} />
                  <BulletItem icon={<TrendingUp className="w-4 h-4" />} text={t('careers.bdmResp4')} />
                  <BulletItem icon={<Sparkles className="w-4 h-4" />} text={t('careers.bdmResp5')} />
                </ul>
              </Section>

              <Section title={t('careers.whatWereLooking')}>
                <ul className="space-y-2.5">
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.bdmReq1')} />
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.bdmReq2')} />
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.bdmReq3')} />
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.bdmReq4')} />
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.bdmReq5')} />
                </ul>
              </Section>

              <Section title={t('careers.compensation')}>
                <p>{t('careers.bdmComp')}</p>
              </Section>
            </div>
          ) : (
            <div className="mt-6">
              <Section title={t('careers.aboutTheRole')}>
                <p>{t('careers.ambassadorAbout')}</p>
              </Section>

              <Section title={t('careers.keyResponsibilities')}>
                <ul className="space-y-2.5">
                  <BulletItem icon={<Megaphone className="w-4 h-4" />} text={t('careers.ambassadorResp1')} />
                  <BulletItem icon={<Heart className="w-4 h-4" />} text={t('careers.ambassadorResp2')} />
                  <BulletItem icon={<Globe className="w-4 h-4" />} text={t('careers.ambassadorResp3')} />
                  <BulletItem icon={<Users className="w-4 h-4" />} text={t('careers.ambassadorResp4')} />
                  <BulletItem icon={<Sparkles className="w-4 h-4" />} text={t('careers.ambassadorResp5')} />
                </ul>
              </Section>

              <Section title={t('careers.whatWereLooking')}>
                <ul className="space-y-2.5">
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.ambassadorReq1')} />
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.ambassadorReq2')} />
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.ambassadorReq3')} />
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.ambassadorReq4')} />
                  <BulletItem icon={<CheckCircle2 className="w-4 h-4" />} text={t('careers.ambassadorReq5')} />
                </ul>
              </Section>

              <Section title={t('careers.compensation')}>
                <p>{t('careers.ambassadorComp')}</p>
              </Section>
            </div>
          )}
        </section>

      {/* Footer */}
      <div className="!mt-8 text-center">
        <p className="text-zinc-400 text-xs">
          {t('careers.footerText')}{' '}
          <a href="mailto:dev@riftn.com" className="text-zinc-300 underline underline-offset-2 hover:text-white transition-colors">{_copy("copy.4001b1e9d20e", { defaultValue: "dev@riftn.com" })}</a>
        </p>
      </div>
      </PageBody>
    </div>
  );
}