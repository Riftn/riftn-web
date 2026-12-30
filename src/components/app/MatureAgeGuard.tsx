import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useMatureContent } from '@/hooks/use-mature-content';
import { supabase } from '@/integrations/supabase/client';
import { ADULT_AGE, ageOn, BIRTH_DATE_PREF, birthFromIso } from '@/lib/birth-date';
import { withWalletHeader } from '@/lib/supabase-wallet-client';

/**
 * People who had mature content on before a date of birth was needed keep it
 * and are not asked. The one exception: an account whose own saved birthday is
 * under 18, which goes off without a word. Only the client can read that date.
 */
export function MatureAgeGuard() {
  const { user, isAuthenticated, walletAddress } = useAuth();
  const [underAge, setUnderAge] = useState<string | null>(null);
  const wallet = walletAddress?.toLowerCase() ?? null;
  const due = isAuthenticated && !!wallet && (user?.showMatureContent === true || user?.matureAgeAsk === true);

  useEffect(() => {
    if (!due || !wallet) return;
    let live = true;
    void (async () => {
      try {
        const { data } = await withWalletHeader(
          supabase.from('user_display_preferences').select('preferences').eq('wallet_address', wallet).maybeSingle(),
          wallet,
        );
        const saved = birthFromIso((data?.preferences as Record<string, unknown> | null | undefined)?.[BIRTH_DATE_PREF]);
        if (live && saved && ageOn(saved) < ADULT_AGE) setUnderAge(wallet);
      } catch { /* checked again on the next visit */ }
    })();
    return () => { live = false; };
  }, [due, wallet]);

  return due && underAge === wallet ? <KeepOff /> : null;
}

function KeepOff() {
  const { patchUser } = useAuth();
  const { turnOffMatureContent } = useMatureContent();
  useEffect(() => {
    turnOffMatureContent();
    patchUser({ showMatureContent: false, matureAgeAsk: false });
    // Once: the patch above unmounts this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
