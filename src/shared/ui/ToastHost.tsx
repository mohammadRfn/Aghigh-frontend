import { useEffect } from 'react';
import * as sonner from 'sonner';

import { attachToasts } from './Toast';
export default function ToastHost() {
  useEffect(() => attachToasts(sonner), []);
  return <sonner.Toaster dir={document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'} />;
}
