import { useTranslation } from 'react-i18next';
import { tagFills, tagWord, type ActivityKind } from './activity';

/** The picture melts into its own dark colour at the foot, so the words on it always read. */
export function CardMelt({ src, soft }: { src?: string | null; /** Lets more of the picture through. */ soft?: boolean }) {
  return <div data-sv-melt data-soft={soft ? '' : undefined} aria-hidden>{src && <img src={src} alt="" draggable={false} onError={e => { e.currentTarget.style.display = 'none'; }} />}</div>;
}

export function CardTag({ kind }: { kind: ActivityKind }) {
  const { t } = useTranslation();
  const [fill, ink] = tagFills[kind];
  return <span data-sv-word-tag style={{ '--tag': fill, '--tag-ink': ink } as React.CSSProperties}>{tagWord(kind, t)}</span>;
}

/**
 * The words of a preview card, in one place on every kind: the word tag, a big
 * title and one line of facts, just above the foot.
 */
export function CardWords({ kind, title, size, line, faces, beside, tagged = true, children }: {
  kind: ActivityKind;
  title?: React.ReactNode;
  size?: 'medium' | 'text' | 'long';
  line?: React.ReactNode;
  /** Small pictures in front of the facts. */
  faces?: (string | null | undefined)[];
  /** Next to the tag. */
  beside?: React.ReactNode;
  /** False where the head says what it is. */
  tagged?: boolean;
  children?: React.ReactNode;
}) {
  const pictures = (faces ?? []).filter((src): src is string => !!src);
  return (
    <div data-sv-words>
      {children}
      {(tagged || beside) && <span data-sv-word-row>{tagged && <CardTag kind={kind} />}{beside}</span>}
      {title && (typeof title === 'string' ? <b data-sv-word-title data-size={size} dir="auto">{title}</b> : <div data-sv-word-title data-size={size} dir="auto">{title}</div>)}
      {line && (
        <span data-sv-word-line>
          {pictures.length > 0 && <i data-sv-word-faces>{pictures.map(src => <img key={src} src={src} alt="" draggable={false} onError={e => { e.currentTarget.style.display = 'none'; }} />)}</i>}
          <span>{line}</span>
        </span>
      )}
    </div>
  );
}
