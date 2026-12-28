/**
 * What the one row a page is about says, put into its early shape
 * (page-start.ts) the moment the row is there. On a phone that is seconds
 * before the app can draw the page, which then has the same words in the same
 * places. Built into the start file of the pages that name one of these
 * (`fill` in src/build/page-list.ts). For a visitor, who has one of two looks.
 */
import { isCanvasTheme } from '@/lib/canvas-themes';
import { isDhbSymbol } from '@/lib/market/dhb-symbols';
import { deviceWidth, fitImage, storageImage } from '@/lib/media-url';
import { holdPageRead, pagePostsAhead } from '@/lib/page-posts';
import type { FeedRow } from './first-post-card';
import type { PostsDrawer } from './first-posts';
import type { PageStart } from './page-start';

export type RowFill = (row: never, shape: HTMLElement, page: PageStart) => void | Promise<void>;

const FAMILY = "Manrope,'Manrope Fallback',sans-serif";

function line(tag: string, type: string, value: string, gap = 0): HTMLElement {
  const el = document.createElement(tag);
  el.style.cssText = `margin:${gap}px 0 0;font:${type} ${FAMILY}`;
  el.textContent = value;
  return el;
}

function picture(bone: HTMLElement, src: string): void {
  const img = Object.assign(new Image(), { alt: '', src });
  img.fetchPriority = 'high';
  img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
  img.onerror = () => img.remove();
  bone.style.overflow = 'hidden';
  bone.append(img);
}

interface StageRow { title?: string | null; description?: string | null; status?: string; scheduled_at?: string | null; ended_at?: string | null; cover_image_url?: string | null }

/** The bones of a Stage in the order src/data/list-bones.ts writes them. */
const STAGE = { card: 0, art: 1, title: 4, date: 5, text: 6, counts: 9, host: 15, player: 17 };
/** As StageDeepLinkPage sets them: a line of the title and of the text, and the space above the date, the text and the counts. */
const LINE = { title: 28, text: 20 };
const GAP = { date: 8, text: 12, counts: 16 };
const TEXT_LINES = 3;

export function fillStage(row: StageRow, shape: HTMLElement): void {
  if (!row.title) return;
  const wide = shape.clientWidth >= 768;
  // A theme with a picture behind the page has a line around the card.
  const edge = isCanvasTheme(document.documentElement.dataset.theme) ? 1 : 0;
  const bones = [...shape.querySelectorAll('i')];
  // The shape was measured on one phone: on a wider one the art is taller.
  const art = ((shape.clientWidth - 32 - 2 * edge) * 9) / 16;
  const taller = art - parseFloat(bones[STAGE.art].style.height);
  bones[STAGE.art].style.height = `${art}px`;
  const move = (from: number, to: number, by: number) => bones.slice(from, to).forEach((bone) => { bone.style.top = `${parseFloat(bone.style.top) + by}px`; });
  const words = document.createElement('div');
  words.style.cssText = `position:absolute;left:${40 + edge}px;right:${40 + edge}px;top:${16 + edge + art + 60.5}px;color:var(--boot-fg,#fff)`;
  const title = line('b', `600 20px/${LINE.title}px`, row.title);
  title.style.display = 'block';
  words.append(title);
  shape.append(words);
  const dated = row.status === 'ended' ? row.ended_at : row.status === 'scheduled' && row.scheduled_at;
  const lower = title.offsetHeight - LINE.title + taller;
  move(STAGE.art + 1, STAGE.title, taller);
  move(STAGE.date, STAGE.text, lower);
  let below = lower;
  if (!dated) {
    bones[STAGE.date].remove();
    below -= GAP.date + LINE.text;
  }
  if (row.description) {
    const text = line('p', `400 14px/${LINE.text}px`, row.description, (dated ? GAP.date + LINE.text : 0) + GAP.text);
    words.append(text);
    below += text.offsetHeight - TEXT_LINES * LINE.text;
  } else below -= GAP.text + TEXT_LINES * LINE.text;
  for (const bone of [bones[STAGE.title], ...bones.slice(STAGE.text, STAGE.counts)]) bone.remove();
  // Only a Stage that is over has its numbers and a player.
  if (row.status !== 'ended') {
    bones.slice(STAGE.counts, STAGE.host).forEach((bone) => bone.remove());
    below -= GAP.counts + LINE.text;
    bones.slice(STAGE.player).forEach((bone) => bone.remove());
    bones[STAGE.card].style.height = `${parseFloat(bones[STAGE.host].style.top) + 112 + below - 16}px`;
  } else bones[STAGE.card].style.height = `${parseFloat(bones[STAGE.card].style.height) + below}px`;
  move(STAGE.counts, bones.length, below);
  if (row.cover_image_url) picture(bones[STAGE.art], fitImage(row.cover_image_url, wide ? 640 : 390));
}

interface CommunityRow { id: string; name?: string; avatar_url?: string | null; kind?: string | null; is_private?: boolean | null; ticker_symbol?: string | null }

/** Its name and logo as CommunityTopBar has them, and its first two posts as CommunityFeed does. */
export async function fillCommunity(row: CommunityRow, shape: HTMLElement, page: PageStart): Promise<void> {
  if (!row.name) return;
  const bones = [...shape.querySelectorAll('i')];
  const name = line('b', '700 15px/18.75px', row.name);
  name.style.cssText += ';position:absolute;left:102px;right:144px;top:13.1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--boot-fg,#fff)';
  bones.find((bone) => bone.className === 't')?.replaceWith(name);
  const logo = document.createElement('span');
  logo.style.cssText = 'position:absolute;left:50px;top:11.5px;width:40px;height:40px;border-radius:20%;background:rgba(255,255,255,.06)';
  const logoAt = (bone: HTMLElement) => bone.offsetLeft > 48 && bone.offsetLeft < 80 && bone.offsetTop < 32;
  bones.filter(logoAt).forEach((bone) => bone.remove());
  shape.append(logo);
  const src = storageImage(row.avatar_url, deviceWidth(48));
  if (src) picture(logo, src);

  // A group opens on its chat, a private community on its closed door, and one with a coin of its own on that coin's price.
  const drawPosts = (window as Window & { __drawPosts?: PostsDrawer }).__drawPosts;
  const grey = document.querySelector('.bskel .bskel-feed');
  const other = row.kind === 'group' || row.kind === 'channel' || row.is_private || (row.ticker_symbol && !isDhbSymbol(row.ticker_symbol));
  if (other || !drawPosts || !grey || !page.row) return;
  const feed = grey.cloneNode(true) as HTMLElement;
  feed.style.cssText = 'position:absolute;left:0;right:0;top:125px;padding:0 12px';
  // The app's styles would put these on glass, and the posts that take their place are not until the app has them.
  feed.querySelectorAll('[data-feed-item]').forEach((card) => card.removeAttribute('data-feed-item'));
  bones.filter((bone) => bone.offsetTop > 110).forEach((bone) => bone.remove());
  if (!isCanvasTheme(document.documentElement.dataset.theme)) {
    // Away from Home, System has a line between posts, not a frame around each (legacy-open.css).
    const lines = document.createElement('style');
    lines.textContent = '.page-bones .bskel-feed-card{border:0;border-bottom:1px solid color-mix(in srgb,var(--boot-fg,#fff) 8%,transparent);border-radius:0;box-shadow:none!important}';
    feed.prepend(lines);
  }
  shape.append(feed);
  shape.style.height = '100%';

  const [database, key] = page.row.split(/communities\?.*&apikey=/);
  const read = <T,>(path: string) => holdPageRead<T[]>(`${database}${path}&apikey=${key}`);
  const [members, shared, posts] = await Promise.all([
    read<{ wallet_address: string }>(`community_members?select=*&community_id=eq.${row.id}&status=eq.active&order=joined_at.asc`),
    read(`community_post_shares?select=token_id%2Cshared_by%2Ccreated_at&community_id=eq.${row.id}&order=created_at.desc%2Ctoken_id.desc&offset=0&limit=20`),
    pagePostsAhead() as Promise<{ result?: FeedRow[] } | null> | undefined,
  ]);
  // Posts that members put there from elsewhere come first, and are asked for one by one.
  if (!members || !shared || shared.length || !feed.isConnected) return;
  const wallets = new Set(members.map((member) => member.wallet_address.toLowerCase()));
  drawPosts(feed, (posts?.result ?? []).filter((post) => wallets.has(String(post.minter).toLowerCase())));
}
