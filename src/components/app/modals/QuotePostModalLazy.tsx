/** Keep the composer mounted after first use for the drawer exit and unfinished work. */
import { Suspense, lazy, useEffect, useState } from 'react';
import type { ComponentProps } from 'react';
import type { QuotePostModal as QuotePostModalComponent } from './QuotePostModal';

const QuotePostModal = lazy(() =>
  import('./QuotePostModal').then((m) => ({ default: m.QuotePostModal })),
);

type QuotePostModalProps = ComponentProps<typeof QuotePostModalComponent>;

export function QuotePostModalLazy(props: QuotePostModalProps) {
  const [everOpened, setEverOpened] = useState(props.open);
  useEffect(() => {
    if (props.open) setEverOpened(true);
  }, [props.open]);

  if (!everOpened) return null;

  return (
    <Suspense fallback={null}>
      <QuotePostModal {...props} />
    </Suspense>
  );
}
