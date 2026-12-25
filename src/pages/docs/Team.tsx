import React from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Linkedin } from "lucide-react";

import tiktokLogo from '@/assets/tiktok-logo.png';
import xLogo from '@/assets/x-logo.png';
import instagramLogo from '@/assets/instagram-logo.png';
import { useLanguage } from '@/contexts/LanguageContext';

const socialIcons = {
  LinkedIn: Linkedin,
};

export default function Team() {
  const { t } = useLanguage();

  const teamMembers = [{
    name: t('team.malName'),
    role: t('team.malRole'),
    bio: t('team.malBio'),
    experience: [t('team.malExp1'), t('team.malExp2'), t('team.malExp3'), t('team.malExp4')],
    socials: [{ platform: 'LinkedIn', url: 'https://uk.linkedin.com/in/malik-jan-turkistani-842b4b195' }, { platform: 'X', url: 'https://x.com/maldoteth' }],
    initials: 'MJ',
    photo: '/media/361bb373-38ee-4888-a4b1-ab8239941261.png'
  }, {
    name: t('team.mikeName'),
    role: t('team.mikeRole'),
    bio: t('team.mikeBio'),
    experience: [t('team.mikeExp1'), t('team.mikeExp2'), t('team.mikeExp3'), t('team.mikeExp4')],
    socials: [{ platform: 'TikTok', url: 'https://www.tiktok.com/@mikehalesmma?lang=en' }, { platform: 'X', url: 'https://x.com/Mikehalesmma' }, { platform: 'Instagram', url: 'https://www.instagram.com/mikehalesmma' }],
    initials: 'MH',
    photo: '/media/4cc7ad51-0d4d-49fd-9307-b932b6dc7246.png'
  }, {
    name: t('team.indiName'),
    role: t('team.indiRole'),
    bio: t('team.indiBio'),
    experience: [t('team.indiExp1'), t('team.indiExp2'), t('team.indiExp3')],
    socials: [{ platform: 'Instagram', url: 'https://www.instagram.com/indijayofficial/?hl=es' }, { platform: 'X', url: 'https://x.com/indijaycammish' }, { platform: 'TikTok', url: 'https://www.tiktok.com/@indijaycammish' }],
    initials: 'IC',
    photo: '/media/e06bb6aa-5093-4691-98a1-7bf09b02a71d.png'
  }, {
    name: t('team.baileyName'),
    role: t('team.baileyRole'),
    bio: t('team.baileyBio'),
    experience: [t('team.baileyExp1'), t('team.baileyExp2'), t('team.baileyExp3')],
    socials: [],
    initials: 'BY',
    photo: '/media/980e65e0-cae8-4ed4-86da-c11e3d42fa69.png'
  }];

  return (
    <div>
      <h1 className="text-4xl font-bold text-foreground">{t('team.title')}</h1>

      <div className="mt-4 divide-y divide-border">
        {teamMembers.map((member) => (
          <section key={member.name} className="space-y-4 py-8">
            <div className="flex items-center gap-4">
              <Avatar className="w-16 h-16">
                {member.photo ? <AvatarImage src={member.photo} alt={member.name} className="object-cover" /> : null}
                <AvatarFallback className="text-lg font-semibold bg-muted text-foreground">
                  {member.initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-semibold text-foreground">{member.name}</h2>
                <p className="text-muted-foreground">{member.role}</p>
              </div>
              <div className="flex shrink-0 items-center">
                {member.socials.map((social) => {
                  const SocialIcon = socialIcons[social.platform as keyof typeof socialIcons];
                  return (
                    <a
                      key={social.platform}
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${member.name}, ${social.platform}`}
                      className="flex h-11 w-9 items-center justify-center text-foreground hover:opacity-70"
                    >
                      {social.platform === 'TikTok' ? (
                        <img src={tiktokLogo} alt="" className="w-5 h-5" />
                      ) : social.platform === 'X' ? (
                        <img src={xLogo} alt="" className="w-5 h-5 invert-0 dark:invert" />
                      ) : social.platform === 'Instagram' ? (
                        <img src={instagramLogo} alt="" className="w-5 h-5" />
                      ) : SocialIcon ? (
                        <SocialIcon className="w-5 h-5" />
                      ) : null}
                    </a>
                  );
                })}
              </div>
            </div>
            <p className="text-muted-foreground leading-relaxed">{member.bio}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground leading-relaxed">
              {member.experience.map((exp) => <li key={exp}>{exp}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
