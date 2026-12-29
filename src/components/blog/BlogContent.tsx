
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ContentRenderer } from './content/ContentRenderer';
import { TeamSection } from './content/TeamSection';

interface BlogContentProps {
  content: string;
}

const BlogContent: React.FC<BlogContentProps> = ({ content }) => {
  const { t } = useTranslation();
  const renderContent = () => {
    if (content.includes('[TEAM_SECTION_START]')) {
      const parts = content.split('[TEAM_SECTION_START]');
      const before = <ContentRenderer key="before" text={parts[0]} />;
      const teamAndAfter = parts[1].split('[TEAM_SECTION_END]');
      const teamContent = teamAndAfter[0];
      const after = teamAndAfter.length > 1 ? <ContentRenderer key="after" text={teamAndAfter[1]} /> : [];
      const renderedTeam = <TeamSection key="team-section" content={teamContent} />;
      
      return [before, renderedTeam, after];
    }
    return <ContentRenderer text={content} />;
  };

  return (
    <div className="prose prose-lg max-w-none">
      {renderContent()}
      {window.location.pathname.includes('transparency-hub-dhbscancom') && (
        <p className="mt-8 font-exo">
          <a href="https://dhbscan.com" target="_blank" rel="noopener noreferrer" className="text-royal-blue underline underline-offset-4">
            {t('copy.9fb89dda2206', { defaultValue: 'Visit dhbscan.com' })}
          </a>
        </p>
      )}
    </div>
  );
};

export default React.memo(BlogContent);
