/** Lives that opened in front of this viewer, so the room can say so once as it appears. */
const opened = new Set<string>();

export const noteLetIn = (streamId?: string): void => { if (streamId) opened.add(streamId); };
export const takeLetIn = (streamId?: string): boolean => !!streamId && opened.delete(streamId);
