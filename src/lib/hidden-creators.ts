/** Names kept out of every feed, whatever the viewer has blocked. */
const HIDDEN_CREATOR_NAMES = [
  'monkey d luffy',
  'monkey d. luffy',
  'monkeydluffy',
  'monkey_d_luffy',
];

export function isHiddenCreatorName(...names: Array<string | null | undefined>): boolean {
  return names.some(name => !!name && HIDDEN_CREATOR_NAMES.some(hidden => name.toLowerCase().includes(hidden)));
}
