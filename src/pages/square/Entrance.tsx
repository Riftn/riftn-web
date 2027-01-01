import { useTranslation } from 'react-i18next';

/**
 * The square in the evening, while the real one loads: a picture that slowly comes
 * towards you, where you are, how to walk, and how far it is. It fades once the square is up.
 */
export function Entrance({ arrived, up, stuck }: { arrived: number; up: boolean; /** Nothing is on its way any more. */ stuck: boolean }) {
  const { t } = useTranslation(), touch = matchMedia('(pointer: coarse)').matches;
  return <>
    <div className="square-show" data-up={up || undefined} aria-hidden="true" />
    <div className="square-door" data-up={up || stuck || undefined}>
      <h1>{t('square.title', 'Town Hall Square')}</h1>
      <p>{touch ? t('square.tipsTouch', 'Walk with the stick and hold it to run. Drag to look around.') : t('square.tips', 'Walk with the arrows or WASD and hold to run. Drag to look around.')}</p>
      <b aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, arrived)})` }} /></b>
    </div>
  </>;
}
