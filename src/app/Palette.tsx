import { Command } from 'cmdk';
import { useState } from 'react';

import { toggleLanguage, useText } from '@/shared/i18n';
import { changeTheme } from '@/shared/lib/theme';
import { Modal } from '@/shared/ui/feedback';
export default function Palette({ onOpen }: { onOpen: (v: boolean) => void }) {
  const [term, setTerm] = useState('');
  const t = useText();
  return (
    <Modal open onOpen={onOpen} title={t('Search and navigate')}>
      <Command shouldFilter={false}>
        <Command.Input aria-label={t('Search')} value={term} onValueChange={setTerm} />
        <Command.List>{([['/',t('Home')],['/cart',t('Shopping bag')],['/orders',t('My orders')],['/account',t('Account')]] as const).filter(([path,label])=>!term||path.includes(term)||label.includes(term)).map(([path,label])=><Command.Item key={path} onSelect={()=> { location.assign(path); }}>{label}</Command.Item>)}
          <Command.Item
            onSelect={() => {
              location.assign(
                '/products' +
                  (term.trim().length >= 3 ? '?q=' + encodeURIComponent(term.trim()) : ''),
              );
            }}
          >
            {t('Search catalog')} {term}
          </Command.Item>
          {/^[a-f0-9-]{36}$/i.test(term) && (
            <Command.Item
              onSelect={() => {
                location.assign('/orders/' + term);
              }}
            >
              {t('Open order')}
            </Command.Item>
          )}
          <Command.Item onSelect={toggleLanguage}>{t('Switch language')}</Command.Item>
          <Command.Item onSelect={changeTheme}>{t('Change theme')}</Command.Item>
        </Command.List>
      </Command>
    </Modal>
  );
}
