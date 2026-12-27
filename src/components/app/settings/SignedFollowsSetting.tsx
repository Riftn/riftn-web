import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2 } from 'lucide-react';
import { toast } from 'sonner';
import Users from '@/components/ui/cut-icons/communities';
import { Switch } from '@/components/ui/switch';
import { followSigningOn, turnOffFollowSigning, turnOnFollowSigning } from '@/lib/follow-graph';
import { efpState, turnOffEfp, turnOnEfp, type EfpState } from '@/lib/efp';
import { SettingsRow } from './SettingsRow';

/**
 * Settings → Profile → "Your follows, on chain". Each follow is signed by the
 * wallet (through a device key it OKs once) and the daily list is stamped on
 * Base, see lib/follow-graph and riftn-backend src/follow-graph. This is
 * where a person turns that on or off for this device, and where they can
 * also keep a copy on EFP (lib/efp).
 */
export function SignedFollowsSetting() {
  const { t } = useTranslation();
  const [on, setOn] = useState(followSigningOn);
  const [busy, setBusy] = useState(false);
  const [efp, setEfp] = useState<EfpState | null>(null);
  const [efpBusy, setEfpBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void efpState().then((state) => { if (alive) setEfp(state); });
    return () => { alive = false; };
  }, []);

  const efpOn = efp?.status === 'on';
  const toggleEfp = async () => {
    setEfpBusy(true);
    try {
      if (efpOn) {
        await turnOffEfp();
        toast.success(t('signedFollows.efpStopped'));
      } else {
        const result = await turnOnEfp();
        if (result === 'on') toast.success(t('signedFollows.efpDone'));
        else if (result === 'already-has-list') toast.error(t('signedFollows.efpHasList'));
        else if (result === 'no-gas') toast.error(t('signedFollows.efpNoGas'));
        else toast.error(t('signedFollows.efpFailed'));
      }
      setEfp(await efpState());
    } finally {
      setEfpBusy(false);
    }
  };

  const toggle = async () => {
    setBusy(true);
    try {
      if (on) {
        await turnOffFollowSigning();
        setOn(false);
        toast.success(t('signedFollows.turnedOff'));
      } else if (await turnOnFollowSigning()) {
        setOn(true);
        toast.success(t('signedFollows.turnedOn'));
      } else {
        toast.error(t('signedFollows.failed'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-setting-anchor="signed-follows" className="space-y-2">
      <SettingsRow
        icon={<Link2 />}
        title={t('signedFollows.title')}
        htmlFor="settings-signed-follows"
        info={<><p>{t('signedFollows.description')}</p><p>{t('signedFollows.hiddenNote')}</p></>}
        action={<Switch id="settings-signed-follows" checked={on} disabled={busy} onCheckedChange={() => void toggle()} />}
      />
      <div data-efp-row>
        <SettingsRow
          icon={<Users />}
          title={t('signedFollows.efpOff')}
          htmlFor="settings-efp"
          description={efpOn ? t('signedFollows.efpOn', { count: efp?.synced ?? 0 }) : undefined}
          info={<p>{t('signedFollows.efpNote')}</p>}
          action={<Switch id="settings-efp" checked={efpOn} disabled={efpBusy} onCheckedChange={() => void toggleEfp()} />}
        />
      </div>
    </div>
  );
}
