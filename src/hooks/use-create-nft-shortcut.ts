import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';

export function useCreateNftShortcut(visiting = false) {
  const { walletAddress, user, isAuthenticated } = useAuth();
  const prefs = useUserPreferences();
  const wallet = isAuthenticated ? walletAddress?.toLowerCase() : undefined;
  const current = !!wallet && prefs?.preferenceWallet === wallet;
  const saved = current ? prefs?.showCreateNft : undefined;
  const joined = Date.parse(user?.createdAt || user?.created_at || '');
  const existing = joined < Date.parse('2027-01-02T10:32:00Z');
  const ready = current && !!prefs?.synced;
  useEffect(() => {
    if (ready && visiting && saved === undefined) prefs?.setPref('showCreateNft', true);
  }, [ready, visiting, saved, prefs]);
  return {
    visible: !!wallet && (saved ?? (existing || (current && prefs?.cryptoInterest === true))),
    ready,
    change: (value: boolean) => { if (ready) prefs?.setPref('showCreateNft', value); },
  };
}
