import { createViewportQuery } from './use-viewport-query';

export const useIsMobile = createViewportQuery('(max-width: 767px)');
