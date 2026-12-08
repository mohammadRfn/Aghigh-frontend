import { cva } from 'class-variance-authority';
import { useReducedMotion } from 'motion/react';
import { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { toggleLanguage, useText } from '../i18n';
import { changeTheme } from '../lib/theme';
import { Modal } from './feedback';
const appearance = cva('control', {
  variants: { tone: { primary: 'primary', secondary: 'secondary' } },
  defaultVariants: { tone: 'secondary' },
});
export function Button({
  tone,
  className = '',
  ...props
}: ComponentProps<'button'> & { tone?: 'primary' | 'secondary' }) {
  return <button type="button" className={appearance({ tone }) + ' ' + className} {...props} />;
}
export function Input({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return (
    <label>
      {label}
      <input {...props} />
    </label>
  );
}
export function Select({ label, ...props }: ComponentProps<'select'> & { label: string }) {
  return (
    <label>
      {label}
      <select {...props} />
    </label>
  );
}
export function Combobox({
  label,
  options,
  ...props
}: ComponentProps<'input'> & { label: string; options: string[] }) {
  const id = useId();
  return (
    <>
      <Input label={label} list={id} {...props} />
      <datalist id={id}>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </datalist>
    </>
  );
}
export function Tabs({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="rail" role="group" aria-label={label}>
      {items.map((v) => (
        <Button
          aria-pressed={v === value}
          key={v}
          onClick={() => {
            onChange(v);
          }}
        >
          {v}
        </Button>
      ))}
    </div>
  );
}
export function Stepper({
  value,
  onChange,
  max,
  label,
  disabled = false,
}: {
  value: number;
  onChange: (v: number) => void;
  max: number;
  label: string;
  disabled?: boolean;
}) {
  const t = useText();
  return (
    <div role="group" className="rail" aria-label={label}>
      <Button
        aria-label={t('Decrease quantity')}
        disabled={disabled || value <= 1}
        onClick={() => {
          onChange(value - 1);
        }}
      >
        −
      </Button>
      <output>{value}</output>
      <Button
        aria-label={t('Increase quantity')}
        disabled={disabled || value >= max}
        onClick={() => {
          onChange(value + 1);
        }}
      >
        +
      </Button>
    </div>
  );
}
export function NumberTicker({ value, format }: { value: bigint; format: (n: bigint) => string }) {
  const reduced = useReducedMotion();
  const [display, set] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    const from = last.current;
    const start = performance.now();
    let frame: number;
    const update = (time: number) => {
      const step = reduced ? 1000 : Math.min(1000, Math.max(0, Math.round((time - start) * 4)));
      last.current = from + ((value - from) * BigInt(step)) / 1000n;
      set(last.current);
      if (step < 1000) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [value, reduced]);
  return <b aria-label={format(value)}>{format(display)}</b>;
}
export function Countdown({ seconds }: { seconds: number }) {
  return (
    <div className={'countdown ' + (seconds < 30 ? 'urgent' : seconds < 120 ? 'amber' : '')}>
      <svg aria-hidden="true" viewBox="0 0 40 40">
        <circle
          cx="20"
          cy="20"
          r="17"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          pathLength="100"
          strokeDasharray={String(Math.min(100, seconds / 9)) + ' 100'}
        />
      </svg>
      <output>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </output>
    </div>
  );
}
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd>{children}</kbd>;
}
export function Avatar({ name }: { name: string }) {
  return (
    <span aria-label={name} className="avatar">
      {Array.from(name)[0]}
    </span>
  );
}
export function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>;
}
export function LanguageSwitch() {
  const t = useText();
  return <Button onClick={toggleLanguage}>{t('Switch language')}</Button>;
}
export function ThemeToggle() {
  const t = useText();
  return <Button onClick={changeTheme}>{t('Change theme')}</Button>;
}
export function Sheet(props: ComponentProps<typeof Modal>) {
  return <Modal {...props} variant="sheet" />;
}
export function Drawer(props: ComponentProps<typeof Modal>) {
  return <Modal {...props} variant="drawer" />;
}
export function Timeline({
  steps,
  current,
}: {
  steps: { key: string; label: ReactNode }[];
  current: string;
}) {
  return (
    <ol className="timeline" aria-live="polite">
      {steps.map((s) => (
        <li aria-current={s.key === current ? 'step' : undefined} key={s.key}>
          {s.label}
        </li>
      ))}
    </ol>
  );
}
