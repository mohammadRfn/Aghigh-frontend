import { useRef, useState } from 'react';

import type { Product } from '@/features/catalog';
import { useText } from '@/shared/i18n';
import { Modal } from '@/shared/ui/feedback';

import { Photo } from './Storefront';
export function Lightbox({
  p,
  images,
  index,
  select,
  open,
  onOpen,
}: {
  p: Product;
  images: { url: string; alt: string }[];
  index: number;
  select: (n: number) => void;
  open: boolean;
  onOpen: (b: boolean) => void;
}) {
  const t = useText(),
    [scale, set] = useState(1);
  const pinch = useRef<{ distance: number; initial: number } | null>(null);
  const next = (delta: number) => {
    if (images.length) select((index + delta + images.length) % images.length);
    set(1);
  };
  const img = images[index];
  return (
    <Modal open={open} onOpen={onOpen} title={p.name}>
      <button
        type="button"
        className="zoom"
        onClick={() => {
          set(scale === 1 ? 2 : 1);
        }}
        aria-label={t('Gallery')}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            next((e.key === 'ArrowRight' ? 1 : -1) * (document.dir === 'rtl' ? -1 : 1));
          }
        }}
        onTouchStart={(e) => {
          const [a, b] = Array.from(e.touches);
          if (a && b)
            pinch.current = {
              distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
              initial: scale,
            };
        }}
        onTouchMove={(e) => {
          const [a, b] = Array.from(e.touches);
          if (pinch.current && a && b)
            set(
              Math.min(
                3,
                Math.max(
                  1,
                  (pinch.current.initial *
                    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) /
                    pinch.current.distance,
                ),
              ),
            );
        }}
        onTouchEnd={() => {
          pinch.current = null;
        }}
      >
        <div style={{ transform: 'scale(' + String(scale) + ')' }}>
          <Photo p={p} src={img?.url} alt={img?.alt} />
        </div>
      </button>
      <div className="rail">
        <button
          onClick={() => {
            next(-1);
          }}
          disabled={images.length < 2}
        >
          {t('Previous image')}
        </button>
        <button
          onClick={() => {
            set(scale === 1 ? 2 : 1);
          }}
        >
          {t('Zoom')}
        </button>
        <button
          onClick={() => {
            next(1);
          }}
          disabled={images.length < 2}
        >
          {t('Next image')}
        </button>
      </div>
    </Modal>
  );
}
