/** Text cards are served by the production worker, shared with mobile. */
export function getTextPostShareImageUrl(tokenId: string | number): string {
  if (!/^[1-9]\d{0,14}$/.test(String(tokenId))) throw new Error('Invalid post id');
  return `https://riftn.com/_og/post/v10/${tokenId}.png`;
}

