import { env } from '../config/env';
const exponents: Record<string, number> = { IRR: 0, JPY: 0, USD: 2, EUR: 2, GBP: 2, KWD: 3 };
export function formatMoney(
  minor: number | bigint,
  currency: string,
  locale: string,
  mode = env.VITE_CURRENCY_DISPLAY,
) {
  if (typeof minor === 'number' && !Number.isSafeInteger(minor))
    throw new RangeError('Unsafe monetary amount');
  const n = BigInt(minor);
  const toman = currency === 'IRR' && mode === 'toman';
  const exp = toman ? 1 : (exponents[currency] ?? 2);
  const divisor = 10n ** BigInt(exp);
  const absolute = n < 0n ? -n : n;
  const remainder = absolute % divisor;
  const nf = new Intl.NumberFormat(locale);
  const parts = nf.format(absolute / divisor);
  const fraction =
    exp && (!toman || remainder)
      ? (nf.formatToParts(1.1).find((p) => p.type === 'decimal')?.value ?? '.') +
        new Intl.NumberFormat(locale, { minimumIntegerDigits: exp, useGrouping: false }).format(
          remainder,
        )
      : '';
  return (
    (n < 0n ? '−' : '') +
    parts +
    fraction +
    ' ' +
    (toman
      ? locale.startsWith('fa')
        ? 'تومان'
        : 'toman'
      : currency === 'IRR' && locale.startsWith('fa')
        ? 'ریال'
        : currency)
  );
}
