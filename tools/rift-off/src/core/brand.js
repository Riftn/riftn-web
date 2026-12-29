/**
 * The game's name, in one place: the pause menu and the page title read it.
 * A host page that embeds the game can pass its own listing name as `?title=`,
 * so the two never disagree.
 */
const given = new URLSearchParams(location.search).get('title') || '';
const clean = given.replace(/[^\p{L}\p{N} '\-]/gu, '').trim().slice(0, 32);

export const GAME_NAME = clean || 'Rift Off';
