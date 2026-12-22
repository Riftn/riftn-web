// Shared visible height for artwork grouped beside a profile name.
export const PROFILE_BADGE_SIZE = 22;
export const VERIFIED_BADGE_SIZE = '0.875rem';
export const PINNED_BADGE_SIZE = '0.93em';

export const badgePosterBounds: Record<string, [number, number, number, number]> = {
  'Crab': [12, 21, 119, 117],
  'Ghost Lobster': [9, 13, 121, 118],
  'Piranha': [8, 16, 121, 124],
  'Giant Tortoise': [11, 17, 122, 112],
  'King Cobra': [16, 8, 117, 124],
  'Octopus': [12, 15, 122, 124],
  'Crocodile': [8, 17, 119, 123],
  'Dolphin': [19, 9, 120, 122],
  'Tiger Shark': [7, 13, 121, 121],
  'Great White Shark': [5, 15, 120, 121],
  'Killer Whale': [19, 11, 93, 98],
  'Blue Whale': [16, 24, 122, 126],
  'Megalodon': [9, 19, 120, 126],
};

/**
 * The rows each badge visibly starts and ends on, measured one by one on the
 * 128px canvas of the still drawn beside names (`[top, bottom]`: the first and
 * last rows at least an eighth as wide as the artwork, so a lone whisker or
 * claw point does not count). Beside a name the bottom row sits on the name's
 * baseline and the distance between the two is the same for every tier, so
 * badges line up along the bottom and read as one size.
 * Keep aligned with `badgeInk` in the mobile app.
 */
export const badgeInk: Record<string, [number, number]> = {
  'Crab': [21, 116],
  'Ghost Lobster': [15, 117],
  'Piranha': [17, 123],
  'Giant Tortoise': [17, 112],
  'King Cobra': [9, 124],
  'Octopus': [16, 123],
  'Crocodile': [23, 121],
  'Dolphin': [9, 120],
  'Tiger Shark': [15, 117],
  'Great White Shark': [17, 119],
  'Killer Whale': [17, 119],
  'Blue Whale': [25, 123],
  'Megalodon': [21, 124],
  'Riftn Gold': [4, 119],
};
