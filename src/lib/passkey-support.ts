/**
 * Can this device sign in with a fingerprint, face or device PIN?
 *
 * The browser only answers that asynchronously, and on some Windows laptops it
 * takes seconds. The sign-in sheet must not wait for it, so the last answer is
 * remembered here and `passkeySupportNow()` always has something to draw from:
 * the remembered answer, or on a first visit whether the browser has passkeys
 * at all. The real answer then corrects it.
 *
 * Kept free of imports: it is on the boot path with the sheet itself.
 */
import { useEffect, useState } from 'react';

const KEY = 'riftn.passkeyHere';

let known: boolean | null = null;
let pending: Promise<boolean> | null = null;

function hasPasskeyApi(): boolean {
  return typeof window !== 'undefined'
    && !!window.PublicKeyCredential
    && !!navigator.credentials?.create
    // Non-secure contexts have no WebAuthn at all (localhost counts as secure).
    && window.isSecureContext
    && typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function';
}

export async function isBiometricUnlockAvailable(): Promise<boolean> {
  try {
    if (!hasPasskeyApi()) return false;
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** The best answer right now, without waiting. */
export function passkeySupportNow(): boolean {
  if (known !== null) return known;
  if (!hasPasskeyApi()) return false;
  try {
    const last = localStorage.getItem(KEY);
    if (last !== null) return last === '1';
  } catch { /* storage blocked */ }
  return true;
}

/** Asks the browser once per tab and remembers the answer for the next visit. */
export function checkPasskeySupport(): Promise<boolean> {
  pending ??= isBiometricUnlockAvailable().then((yes) => {
    known = yes;
    try { localStorage.setItem(KEY, yes ? '1' : '0'); } catch { /* storage blocked */ }
    return yes;
  });
  return pending;
}

/** `passkeySupportNow()`, corrected once the browser has answered. */
export function usePasskeySupport(): boolean {
  const [supported, setSupported] = useState(passkeySupportNow);
  useEffect(() => {
    let live = true;
    void checkPasskeySupport().then((yes) => { if (live) setSupported(yes); });
    return () => { live = false; };
  }, []);
  return supported;
}
