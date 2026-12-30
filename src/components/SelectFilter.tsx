/** A list that narrows another one. Its first option, with the text of `any`, narrows nothing. */
export function SelectFilter<T extends string>({ label, any, options, text = String, value, onChange, disabled }: {
  label: string; any: string; options: readonly T[]; text?: (value: T) => string; value: T | undefined; onChange: (value: T | undefined) => void; disabled?: boolean;
}) {
  return (
    <select aria-label={label} disabled={disabled} value={value ?? ''} onChange={(event) => onChange((event.target.value || undefined) as T | undefined)}>
      <option value="">{any}</option>
      {options.map((option) => <option key={option} value={option}>{text(option)}</option>)}
    </select>
  );
}
