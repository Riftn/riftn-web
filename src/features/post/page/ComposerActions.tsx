/** The few things a layout can ask of the composer besides showing its parts. */
import { createContext, useContext } from 'react';

export interface ComposerActions {
  authorName: string;
  /** Open the file picker and put what was picked in the post. */
  pickFiles: (kind: 'image' | 'video' | 'audio') => void;
  record: () => void;
  camera: () => void;
  /** Tag people on the photos; left out when there is nobody to tag on. */
  tagPeople?: () => void;
  /** There is room for another photo. */
  photoLimitLeft: boolean;
}

export const ComposerActionsContext = createContext<ComposerActions>({ authorName: '', pickFiles: () => undefined, record: () => undefined, camera: () => undefined, photoLimitLeft: true });
export const useComposerActions = () => useContext(ComposerActionsContext);
