import { useId, useState } from 'react';

import { useText } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';
export function PriceRange({
  min,
  max,
  observed,
  currency,
}: {
  min: number | undefined;
  max: number | undefined;
  observed: number;
  currency: string;
}) {
  const t = useText(),
    id = useId();
  const [low, setLow] = useState(min?.toString() ?? ''),
    [high, setHigh] = useState(max?.toString() ?? '');
  const ceiling = Math.max(1, observed, Number(low), Number(high));
  return (
    <fieldset>
      <legend>{t('Price range')}</legend>
      {(['min', 'max'] as const).map((key) => {
        const v = key === 'min' ? low : high;
        const set = key === 'min' ? setLow : setHigh;
        const label = key === 'min' ? t('Minimum price') : t('Maximum price');
        return (
          <div key={key}>
            <label>
              {label}
              <input
                type="number"
                name={key}
                min={0}
                step={1}
                value={v}
                onChange={(e) => {
                  set(e.target.value);
                }}
                aria-describedby={id + key}
              />
            </label>
            <input
              type="range"
              aria-label={label}
              min={0}
              max={ceiling}
              value={v || (key === 'min' ? 0 : ceiling)}
              onChange={(e) => {
                set(e.target.value);
              }}
            />
            <output id={id + key}>
              {v && formatMoney(Number(v), currency, document.documentElement.lang)}
            </output>
          </div>
        );
      })}
    </fieldset>
  );
}
