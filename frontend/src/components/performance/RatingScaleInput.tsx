import type { RatingScaleOption } from '../../types';
import { coerceNumber, formatDecimal } from '../../utils';

function formatValue(value: number | string): string {
  return formatDecimal(value);
}

interface RatingScaleInputProps {
  label?: string;
  options: RatingScaleOption[];
  value?: number | string | null;
  disabled?: boolean;
  onChange?: (nextValue: number) => void;
}

export function RatingScaleInput({
  label,
  options,
  value,
  disabled = false,
  onChange,
}: RatingScaleInputProps) {
  return (
    <div className="space-y-3">
      {label ? <p className="text-sm font-medium text-slate-700">{label}</p> : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {options
          .slice()
          .sort(
            (left, right) =>
              left.sort_order - right.sort_order ||
              (coerceNumber(left.value) ?? 0) - (coerceNumber(right.value) ?? 0),
          )
          .map((option) => {
            const optionValue = coerceNumber(option.value);
            const isActive = coerceNumber(value) === optionValue;

            return (
              <button
                key={`${option.value}-${option.label}`}
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (optionValue !== null && optionValue !== undefined) {
                    onChange?.(optionValue);
                  }
                }}
                className={`rounded-2xl border px-4 py-3 text-left transition-colors ${
                  isActive
                    ? 'border-teal-500 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <p className="text-sm font-semibold">{formatValue(option.value)}</p>
                <p className="mt-1 text-xs text-slate-500">{option.label}</p>
              </button>
            );
          })}
      </div>
    </div>
  );
}
