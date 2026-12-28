/** A small two-way choice, like Tokens or $. */
export function AdSegment<T extends string>({ value, onChange, options, label, disabled }: {
  value: T;
  onChange: (value: T) => void;
  options: readonly { id: T; label: string }[];
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="ads-segment" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={option.id === value} disabled={disabled} onClick={() => onChange(option.id)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
