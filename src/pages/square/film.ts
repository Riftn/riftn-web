const FILM = 'riftn.square.film';
/** Whoever pays by the megabyte gets the picture, and so does whoever stopped the film last time. */
export const filmed = () => { try { const said = localStorage.getItem(FILM); if (said) return said === '1'; } catch { /* a private window */ } return !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData; };
export const remember = (film: boolean) => { try { localStorage.setItem(FILM, film ? '1' : '0'); } catch { /* a private window */ } };
