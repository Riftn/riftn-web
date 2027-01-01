import { createContext, useContext } from 'react';

/** What a look needs to know about the post around it. Null = the normal cards. */
export interface PostLooks {
  /** The author's picture: the glow behind a poll. */
  avatar?: string;
  /** The look is a card in a post (it keeps its own shape and its button), not a tile. */
  card?: boolean;
  /** The post has words of its own beside the look. */
  own?: boolean;
  /** Too small for second lines: a three-across profile tile. */
  small?: boolean;
}

export const PostLooksContext = createContext<PostLooks | null>(null);
export const usePostLooks = () => useContext(PostLooksContext);
