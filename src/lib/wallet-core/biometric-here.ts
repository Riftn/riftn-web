// ── "Biometrics have worked on this device" memory ──────────────────────────
// Wraps live in user_wallet_passkeys, which is account-wide: enrolling on a
// phone writes a row that a desktop browser can read but generally cannot use.
// So "this account has a wrap" says nothing about whether biometrics work
// HERE, and gating the enrolment offer on it left every later device stuck on
// the password forever — never offered enrolment, while the unlock screen
// still rendered a biometric button backed by a credential this device does
// not hold.
//
// The wrap list can't answer the question either way, because passkeys do sync
// within an ecosystem (iCloud Keychain, Google Password Manager) and WebAuthn
// deliberately gives no way to enumerate what's present. The only honest
// signal is whether biometrics have actually succeeded on this device, so
// that's what we record — on enrolment or on a real unlock.

// A file of its own: signing in only asks this question, and would otherwise
// carry the passkey and password-encryption code to every page.

const USABLE_HERE_KEY = "dehub_biometric_usable_here";
const MAX_REMEMBERED_USERS = 10;

function readUsableHere(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(USABLE_HERE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** True once biometrics have successfully enrolled or unlocked on this device. */
export function hasBiometricUsableHere(userId: string): boolean {
  return readUsableHere().includes(userId);
}

export function markBiometricUsableHere(userId: string): void {
  try {
    const next = [...new Set([...readUsableHere(), userId])].slice(-MAX_REMEMBERED_USERS);
    localStorage.setItem(USABLE_HERE_KEY, JSON.stringify(next));
  } catch { /* private mode — worst case they're offered enrolment again */ }
}

/** Drop the marker when the last credential is removed, so the offer returns. */
export function forgetBiometricUsableHere(userId: string): void {
  try {
    const next = readUsableHere().filter((id) => id !== userId);
    if (next.length) localStorage.setItem(USABLE_HERE_KEY, JSON.stringify(next));
    else localStorage.removeItem(USABLE_HERE_KEY);
  } catch { /* ignore */ }
}
