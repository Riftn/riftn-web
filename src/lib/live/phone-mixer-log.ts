// The WebView has no site session. Keep diagnostics local and omit media errors,
// which can carry descriptions of a peer or a connection.
export function createLogger(area: string) {
  return { warn: (message: string) => console.warn(area, message) };
}
