const ORIGIN = 'https://identity.deso.org';
type Owner = { publicKey: string; accessLevel: 2; encryptedSeedHex: string; accessLevelHmac: string };

/** Accept only direct-owner, least-privilege Identity login credentials.
 * The encrypted credential is ephemeral and stays between Identity windows.
 * No signing, deriving, decrypting, transaction or storage API is called.
 */
export function ownerFromDesoLogin(payload: unknown): Owner {
  const p = payload as { publicKeyAdded?: string; signedUp?: boolean; users?: Record<string, Record<string, unknown>> } | undefined;
  const publicKey = p?.publicKeyAdded;
  const user = publicKey ? p?.users?.[publicKey] : undefined;
  if (!publicKey || !/^BC[1-9A-HJ-NP-Za-km-z]{50,60}$/.test(publicKey) || p?.signedUp || !user ||
      user.accessLevel !== 2 || user.derivedPublicKeyBase58Check ||
      typeof user.encryptedSeedHex !== 'string' || !user.encryptedSeedHex || user.encryptedSeedHex.length > 4096 ||
      typeof user.accessLevelHmac !== 'string' || !user.accessLevelHmac || user.accessLevelHmac.length > 4096) {
    throw new Error('Unsupported DeSo Identity login');
  }
  return { publicKey, accessLevel: 2, encryptedSeedHex: user.encryptedSeedHex, accessLevelHmac: user.accessLevelHmac };
}

/** User gesture opens official DeSo Identity with ApproveAll (level 2).
 * A short-lived JWT proves ownership to Riftn's server. Never store the
 * encrypted seed, HMAC or JWT in local/session storage. Pin origin, source
 * and request ID on both sides of the official window/iframe handshake.
 */
export function connectDesoIdentity(signal?: AbortSignal): Promise<{ publicKey: string; jwt: string }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new Error('Cancelled')); return; }
    let popup: Window | null = null;
    const frame = document.createElement('iframe');
    frame.title = 'DeSo Identity';
    frame.hidden = true;
    frame.src = ORIGIN;
    let owner: Owner | null = null;
    let initialized = false;
    let requested = false;
    let done = false;
    const id = crypto.randomUUID();
    let timeout = 0;
    let closed = 0;
    const finish = (error?: Error, proof?: { publicKey: string; jwt: string }) => {
      if (done) return;
      done = true;
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timeout);
      window.clearInterval(closed);
      signal?.removeEventListener('abort', abort);
      popup?.close();
      frame.remove();
      owner = null;
      if (error || !proof) reject(error || new Error('DeSo verification unavailable'));
      else resolve(proof);
    };
    const abort = () => finish(new Error('Cancelled'));
    const requestJwt = () => {
      if (!initialized || !owner || requested || !frame.contentWindow) return;
      requested = true;
      // Only opaque Identity credentials pass back to the official iframe.
      frame.contentWindow.postMessage({
        id, service: 'identity', method: 'jwt',
        payload: { accessLevel: 2, encryptedSeedHex: owner.encryptedSeedHex, accessLevelHmac: owner.accessLevelHmac },
      }, ORIGIN);
    };
    function onMessage(event: MessageEvent) {
      if (event.origin !== ORIGIN || !event.data || event.data.service !== 'identity') return;
      const isPopup = popup !== null && event.source === popup;
      const isFrame = frame.contentWindow !== null && event.source === frame.contentWindow;
      if (!isPopup && !isFrame) return;
      const message = event.data;
      if (message.method === 'initialize' && typeof message.id === 'string') {
        (isPopup ? popup : frame.contentWindow)?.postMessage({ id: message.id, service: 'identity', payload: {} }, ORIGIN);
        if (isFrame) { initialized = true; requestJwt(); }
      } else if (isPopup && message.method === 'login') {
        try {
          owner = ownerFromDesoLogin(message.payload);
          popup?.close();
          requestJwt();
        } catch { finish(new Error('DeSo did not return a level-2 owner sign-in')); }
      } else if (isFrame && requested && owner && message.id === id) {
        const jwt = message.payload?.jwt;
        if (typeof jwt !== 'string' || jwt.length > 4096) { finish(new Error('DeSo verification failed')); return; }
        finish(undefined, { publicKey: owner.publicKey, jwt });
      }
    }
    window.addEventListener('message', onMessage);
    signal?.addEventListener('abort', abort, { once: true });
    popup = window.open(ORIGIN + '/log-in?accessLevelRequest=2', 'riftn-deso-identity', 'popup,width=520,height=720');
    if (!popup) { finish(new Error('Allow the DeSo sign-in popup')); return; }
    document.body.appendChild(frame);
    timeout = window.setTimeout(() => finish(new Error('DeSo verification timed out')), 120_000);
    closed = window.setInterval(() => {
      if (popup?.closed && !owner) finish(new Error('DeSo sign-in cancelled'));
    }, 750);
  });
}
