import { Mail } from 'lucide-react';
import MessageCircle from '@/components/ui/cut-icons/messages';
import Send from '@/components/ui/cut-icons/send';
import Users from '@/components/ui/cut-icons/communities';
import ChevronRight from '@/components/ui/cut-icons/next';
import { useLanguage } from '@/contexts/LanguageContext';

type Row = { title: string; link: string; note?: string; icon: typeof Send };

/** One hairline list; the whole row is the link. */
function Links({ title, rows }: { title?: string; rows: Row[] }) {
  return (
    <section>
      {title && <h2 className="mb-2 text-lg font-semibold text-foreground font-exo">{title}</h2>}
      <ul className="divide-y divide-border">
        {rows.map((row) => (
          <li key={row.title}>
            <a href={row.link} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-3 py-2 text-foreground hover:opacity-80">
              <row.icon className="h-5 w-5 shrink-0" />
              <span className="min-w-0 flex-1 font-exo">
                <span className="block font-medium">{row.title}</span>
                {row.note && <span className="block text-sm text-muted-foreground">{row.note}</span>}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

const Contact = () => {
  const { t } = useLanguage();
  return (
    <div className="space-y-8">
      <h1 className="text-4xl font-bold text-foreground font-exo">{t('contact.title')}</h1>
      <Links rows={[
        { title: t('contact.telegram'), link: 'https://t.me/riftn_com', icon: Send },
        { title: t('contact.discord'), link: 'https://discord.gg/dehub', icon: Users },
        { title: t('contact.directMessageDesc'), link: 'https://riftn.com/riftn', icon: MessageCircle },
        { title: 'dev@riftn.com', link: 'mailto:dev@riftn.com', icon: Mail },
      ]} />
      <Links title={t('contact.communityChannels')} rows={[
        { title: t('contact.turkish'), link: 'https://t.me/Dehub_Turkish', icon: Send },
        { title: t('contact.arabic'), link: 'https://t.me/Dehub_Arabic', icon: Send },
        { title: t('contact.hindi'), link: 'https://t.me/dehub_hindi', icon: Send },
        { title: t('contact.china'), link: 'https://t.me/dehub_china', icon: Send },
        { title: t('contact.indonesia'), link: 'https://t.me/dehub_indonesia', icon: Send },
        { title: t('contact.germany'), link: 'https://t.me/dehub_dach', icon: Send },
        { title: t('contact.vietnam'), link: 'https://t.me/dehub_vietnam', icon: Send },
        { title: t('contact.philippines'), link: 'https://t.me/DeHub_Philippines', icon: Send },
      ]} />
      <Links title={t('contact.gatedChannels')} rows={[
        { title: t('contact.holders'), link: 'https://t.me/c/2488788799/1/10563', icon: Users },
        { title: t('contact.whales'), note: t('contact.whalesDesc'), link: 'https://t.me/c/2488788799/1/10563', icon: Users },
      ]} />
    </div>
  );
};

export default Contact;
