import React from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

interface TeamMember {
  name: string;
  role: string;
  photo: string;
  bio: string;
  experience: string[];
  initials: string;
}

const parseTeamMembers = (content: string): TeamMember[] => {
  const members: TeamMember[] = [];
  const memberBlocks = content.trim().split('### ').filter(b => b.trim() !== '');
  
  for (const block of memberBlocks) {
    const lines = block.trim().split('\n').filter(l => l.trim() !== '');
    if (lines.length < 2) continue;
    
    const header = lines.shift()!.split(' - ');
    const name = header[0]?.trim() ?? 'N/A';
    const role = header[1]?.trim() ?? 'N/A';
    
    const imageLine = lines.shift()!;
    const imageUrlMatch = imageLine.match(/\((.*?)\)/);
    const imageUrl = imageUrlMatch ? imageUrlMatch[1] : '';
    
    const bioLines: string[] = [];
    const experience: string[] = [];
    let readingBio = true;
    
    for (const line of lines) {
      if (line.startsWith('**Key Experience:**')) {
        readingBio = false;
        continue;
      }
      if (readingBio) {
        bioLines.push(line);
      } else if (line.startsWith('- ')) {
        experience.push(line.substring(2));
      }
    }
    
    members.push({
      name,
      role,
      photo: imageUrl,
      bio: bioLines.join(' '),
      experience,
      initials: name.split(' ').map(n => n[0]).join('')
    });
  }
  
  return members;
};

interface TeamSectionProps {
  content: string;
}

export const TeamSection: React.FC<TeamSectionProps> = ({ content }) => (
  <ul className="not-prose my-8 divide-y divide-border">
    {parseTeamMembers(content).map((member) => (
      <li key={member.name} className="flex gap-4 py-6 first:pt-0 last:pb-0">
        <Avatar className="size-14 shrink-0">
          <AvatarImage src={member.photo} alt={member.name} className="object-cover" />
          <AvatarFallback className="bg-zinc-800 text-base font-semibold text-white">{member.initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 text-sm leading-relaxed text-royal-blue/80">
          <h3 className="text-lg font-bold leading-snug text-royal-blue">{member.name}</h3>
          <p className="mb-2">{member.role}</p>
          <p>{member.bio}</p>
          {member.experience.length > 0 && (
            <ul className="mt-3 list-disc space-y-1.5 ps-4">
              {member.experience.map((line) => <li key={line}>{line}</li>)}
            </ul>
          )}
        </div>
      </li>
    ))}
  </ul>
);
