/** Riftn's API, always with its `/api` prefix, whether or not the setting spells it out. */
export const apiBase = (setting = Deno.env.get('DEHUB_API_BASE')): string =>
  `${(setting || 'https://api.dehub.io').replace(/\/+$/, '').replace(/\/api$/, '')}/api`;
