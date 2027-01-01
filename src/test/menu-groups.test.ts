import { describe, expect, it } from 'vitest';
import { NAV_ITEMS } from '@/constants/app.constants';
import { DESKTOP_MENU_GROUPS, MENU_GROUPS, MENU_UNGROUPED, favoritesGroup, groupMenuItems } from '@/components/app/navigation/menu-groups';
import { normaliseMenuLayout } from '@/lib/menu-layout';
import { sanitiseMenuGroupMoves } from '@/lib/menu-group-moves';
import { navItemId } from '@/components/app/navigation/nav-item-id';

describe('menu groups', () => {
  it('gives every menu page a group, except the ones left out on purpose', () => {
    const named = new Set(MENU_GROUPS.flatMap((group) => group.labels));
    const homeless = NAV_ITEMS.map((item) => item.label).filter((label) => !named.has(label) && !MENU_UNGROUPED.has(label));
    expect(homeless).toEqual([]);
  });

  it('never names a page twice', () => {
    const labels = MENU_GROUPS.flatMap((group) => group.labels);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('opens Discover with what people watch, hear and read, and leaves Create to making things', () => {
    const groups = groupMenuItems(NAV_ITEMS);
    const labels = (id: string) => groups.find((group) => group.id === id)!.items.map((item) => item.label);
    expect(labels('discover').slice(0, 4)).toEqual(['Live TV', 'Music', 'Stages', 'Books']);
    expect(labels('create')).toEqual(['My Files', 'Creator', 'Editor', 'Import', 'Packs']);
  });

  it('keeps Main to one 3x3 screen', () => {
    const main = groupMenuItems(NAV_ITEMS)[0];
    expect(main.id).toBe('main');
    expect(main.items.length).toBeLessThanOrEqual(9);
  });

  it('puts Arcade right above Communities on desktop only', () => {
    const labels = (id: string, defs = MENU_GROUPS) => groupMenuItems(NAV_ITEMS, {}, defs).find((group) => group.id === id)!.items.map((item) => item.label);
    const main = labels('main', DESKTOP_MENU_GROUPS);
    expect(main[main.indexOf('Communities') - 1]).toBe('Arcade');
    expect(labels('discover', DESKTOP_MENU_GROUPS)).not.toContain('Arcade');
    expect(labels('main')).not.toContain('Arcade');
    expect(labels('discover')).toContain('Arcade');
  });

  it('puts a page no group names at the end of the last group', () => {
    const extra = { ...NAV_ITEMS[1], label: 'Brand New Page', path: '/brand-new' };
    const groups = groupMenuItems([...NAV_ITEMS, extra]);
    expect(groups[groups.length - 1].items.at(-1)?.label).toBe('Brand New Page');
  });

  it('drops empty groups and leaves Home out', () => {
    const groups = groupMenuItems(NAV_ITEMS.filter((item) => item.label === 'Home' || item.label === 'Settings'));
    expect(groups.map((group) => group.id)).toEqual(['main']);
    expect(groups[0].items.map((item) => item.label)).toEqual(['Settings']);
  });

  it('defaults the layout to tabs', () => {
    expect(normaliseMenuLayout(undefined)).toBe('tabs');
    expect(normaliseMenuLayout('junk')).toBe('tabs');
    expect(normaliseMenuLayout('folders')).toBe('folders');
  });

  it('moves a page to the group the person dropped it on, and only there', () => {
    const wallet = NAV_ITEMS.find((item) => item.label === 'Wallet')!;
    const id = navItemId(wallet);
    const groups = groupMenuItems(NAV_ITEMS, { [id]: 'create' });
    expect(groups.find((g) => g.id === 'main')!.items.map((i) => i.label)).not.toContain('Wallet');
    expect(groups.find((g) => g.id === 'create')!.items.map((i) => i.label)).toContain('Wallet');
    expect(groups.flatMap((g) => g.items).filter((i) => i.label === 'Wallet')).toHaveLength(1);
  });

  it('shows NFTs & Fractions, Usernames and Accounts by default, one after another', () => {
    const groups = groupMenuItems(NAV_ITEMS);
    const money = groups.find((g) => g.id === 'money')!.items.map((i) => i.label);
    const at = money.indexOf('NFT Market');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(money.slice(at, at + 3)).toEqual(['NFT Market', 'Usernames', 'Accounts']);
    expect(groups.find((g) => g.id === 'money')!.extras).toBeUndefined();
    const rail = NAV_ITEMS.map((i) => i.label);
    const r = rail.indexOf('NFT Market');
    expect(rail.slice(r, r + 3)).toEqual(['NFT Market', 'Usernames', 'Accounts']);
    const nft = NAV_ITEMS.find((item) => item.label === 'NFT Market')!;
    const moved = groupMenuItems(NAV_ITEMS, { [navItemId(nft)]: 'main' });
    expect(moved.find((g) => g.id === 'main')!.items.map((i) => i.label)).toContain('NFT Market');
    expect(favoritesGroup(NAV_ITEMS, [navItemId(nft)]).items.map((i) => i.label)).toEqual(['NFT Market']);
  });

  it('drops moves that are not a real group', () => {
    expect(sanitiseMenuGroupMoves({ 'nav.wallet': 'nowhere', 'nav.stats': 'money' })).toEqual({ 'nav.stats': 'money' });
  });
});

