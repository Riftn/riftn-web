import { createViewportQuery } from './use-viewport-query';

// Right from the first draw: starting from "no" drew every post in a feed twice.
export const useIsTouchDevice = createViewportQuery('(max-width: 1023px)');
