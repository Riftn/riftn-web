/** Going and Interested, side by side: the one you picked is filled and ticked. */
import { useState } from 'react';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { ConfirmTick } from '@/components/ui/confirm-tick';

type Choice = 'going' | 'interested';

export function RsvpButtons({ mine, labels, onAnswer, disabled }: {
  mine: Choice | null;
  labels: Record<Choice, string>;
  onAnswer: (choice: Choice) => void;
  disabled?: boolean;
}) {
  const [cheer, setCheer] = useState(0);
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['going', 'interested'] as const).map(choice => {
        const on = mine === choice;
        return (
          <KitButton
            key={choice}
            variant={on ? 'primary' : 'quiet'}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => {
              if (choice === 'going' && !on) setCheer(taps => taps + 1);
              onAnswer(choice);
            }}
          >
            {on && <ConfirmTick cheer={choice === 'going' ? cheer : 0} />}{labels[choice]}
          </KitButton>
        );
      })}
    </div>
  );
}
