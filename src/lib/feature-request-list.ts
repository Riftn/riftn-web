export function requestListErrors(query: {
  isError: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => unknown;
}) {
  // A failed append leaves the previous pages available in the query cache.
  return {
    showListError: query.isError && !query.isFetchNextPageError,
    retryNextPage: query.isFetchNextPageError ? () => { void query.fetchNextPage(); } : undefined,
  };
}
