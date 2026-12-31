// Translation files use stable document names. Only the public address moved.
// Never apply this mapping to a user-entered URL or a profile link.
const game = '/christmasjackpot';
const documentId = '/jackpot';
const link = path => `href="https://riftn.com${path}"`;

export function localeDocumentPath(route) {
  return route === game ? documentId : route;
}

export function publicLocaleRoute(id) {
  return id === documentId ? game : id;
}

// The translated Explore directory and game page both include a game link.
// Store the reference by document ID and resolve it only in these two templates.
export function localeTemplate(route, body) {
  if (route !== game && route !== '/explore') return body;
  return body.replaceAll(link(game), link(documentId));
}

export function renderLocaleBody(route, body) {
  if (route !== game && route !== '/explore') return body;
  return body.replaceAll(link(documentId), link(game));
}
