import type { TFunction } from 'i18next';

// Category names come from the server in English. These are the common ones,
// shown in the reader's language the same way the app does.
const TOPIC_KEYS: Record<string, string> = {
  general: 'settings.general',
  funny: 'liveStudio.bot.personalities.funny',
  humor: 'exploreTopics.humor',
  humour: 'exploreTopics.humor',
  life: 'exploreTopics.life',
  meme: 'editor.templates.meme.title',
  music: 'explorePage.music',
  gaming: 'explorePage.gaming',
  art: 'explorePage.art',
  entertainment: 'explorePage.entertainment',
  finance: 'miniApps.category.finance',
  sport: 'welcome.topic.sports',
  sports: 'welcome.topic.sports',
  travel: 'welcome.topic.travel',
  comedy: 'welcome.topic.comedy',
  tech: 'welcome.topic.tech',
  food: 'welcome.topic.food',
  news: 'welcome.topic.news',
};

export function topicLabel(name: string, t: TFunction): string {
  const lower = (name || '').toLowerCase();
  if (lower === 'riftn') return 'Riftn';
  if (lower === 'dehub') return 'DeHub';
  const key = TOPIC_KEYS[lower];
  if (!key) return name;
  const shown = t(key, { defaultValue: name });
  return typeof shown === 'string' && shown ? shown : name;
}
