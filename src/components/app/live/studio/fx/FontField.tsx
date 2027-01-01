/** A look's typeface: the built-in ones, and the creator's own. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FilePick } from '@/components/app/FilePick';
import { FONT_LICENSES, MAX_FONT_BYTES, addFont, errorCode, isMissing, myFonts, removeFont, type FontLicense, type LicensedFont } from '@/lib/api/dehub/overlay-packs';
import { isOwnFont, ownFace, baseFace, type Look, type OwnFont } from '@/lib/live-overlay/fx/config';
import { FONT_IDS, FONT_NAMES, type FaceId } from '@/lib/live-overlay/fx/pen';
import { Pick, TextButton } from './controls';

export const myFontsKey = ['my-overlay-fonts'] as const;

/** Why a font was not taken, in the studio's own words. */
const WHY: Record<string, string> = { FONT_TYPE: 'type', FONT_WOFF2: 'woff2', FONT_COLLECTION: 'collection', FONT_SIZE: 'size', FONT_DAMAGED: 'damaged', FONT_RESTRICTED: 'restricted' };

interface Props {
  face: FaceId;
  /** Typefaces this overlay already carries. */
  fonts: readonly OwnFont[];
  onBuiltIn: (font: Look['font']) => void;
  onOwn: (font: OwnFont) => void;
}

export function FontField({ face, fonts, onBuiltIn, onOwn }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [license, setLicense] = useState<FontLicense>('open');
  const { data: mine, isSuccess } = useQuery<LicensedFont[]>({
    queryKey: myFontsKey,
    queryFn: myFonts,
    staleTime: 5 * 60_000,
    retry: (count, err) => !isMissing(err) && count < 2,
  });
  const all: OwnFont[] = [...(mine ?? []), ...fonts.filter((f) => !mine?.some((m) => m.id === f.id))];
  const id = ownFace(face);
  const worn = mine?.find((f) => f.id === id);

  const add = useMutation({
    mutationFn: (file: File) => (file.size > MAX_FONT_BYTES ? Promise.reject(Object.assign(new Error('size'), { code: 'FONT_SIZE' })) : addFont(file, license)),
    onSuccess: (font) => {
      queryClient.setQueryData<LicensedFont[]>(myFontsKey, (had) => [font, ...(had ?? []).filter((f) => f.id !== font.id)]);
      setAdding(false);
      onOwn(font);
    },
    onError: (err) => toast.error(t(`liveStudio.fx.font.problems.${WHY[errorCode(err)] ?? 'failed'}`)),
  });
  const remove = useMutation({
    mutationFn: (font: LicensedFont) => removeFont(font.id),
    onSuccess: (_, font) => {
      queryClient.setQueryData<LicensedFont[]>(myFontsKey, (had) => (had ?? []).filter((f) => f.id !== font.id));
      onBuiltIn(undefined);
    },
    onError: () => toast.error(t('liveStudio.fx.font.inUse')),
  });

  return (
    <div>
      <Pick<string>
        label={t('liveStudio.fx.look.font')}
        value={id ? `own:${id}` : baseFace(face)}
        options={[...all.map((f) => [`own:${f.id}`, f.name] as const), ...FONT_IDS.map((f) => [f, FONT_NAMES[f]] as const)]}
        onChange={(v) => {
          const own = isOwnFont(v) && all.find((f) => `own:${f.id}` === v);
          if (own) onOwn(own);
          else onBuiltIn(v as Look['font']);
        }}
      />
      {isSuccess && (
        <div className="flex flex-wrap gap-x-4">
          <TextButton expanded={adding} onClick={() => setAdding((v) => !v)}>{t('liveStudio.fx.font.add')}</TextButton>
          {worn && <TextButton disabled={remove.isPending} label={`${t('common.delete')}: ${worn.name}`} onClick={() => remove.mutate(worn)}>{t('common.delete')}</TextButton>}
        </div>
      )}
      {isSuccess && adding && (
        <div className="space-y-2">
          <Pick<FontLicense> label={t('liveStudio.fx.font.license')} value={license} options={FONT_LICENSES.map((l) => [l, t(`liveStudio.fx.font.licenses.${l}`)] as const)} onChange={setLicense} />
          <FilePick label={add.isPending ? t('liveStudio.fx.upload.busy') : t('liveStudio.fx.font.pick')} accept=".ttf,.otf,.woff,font/ttf,font/otf,font/woff" disabled={add.isPending} onPick={(f) => f && add.mutate(f)} />
        </div>
      )}
    </div>
  );
}
