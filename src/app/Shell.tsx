import { Link, Outlet, useLocation } from '@tanstack/react-router';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';

import { changeTheme } from '@/shared/lib/theme';
const Palette = lazy(() => import('./Palette'));
import { Gem, Languages, Moon, Search, ShoppingBag, UserRound } from 'lucide-react';

import { useSession } from '@/features/auth';
import { useCart } from '@/features/cart';
import { traffic } from '@/shared/api/http';
import { toggleLanguage, useText } from '@/shared/i18n';
import { useLimit } from '@/shared/ui/feedback';
import { ToastHost } from '@/shared/ui/Toast';
const Chat = lazy(() => import('@/features/chat').then((m) => ({ default: m.Console })));
const CategoryMenu = lazy(() => import('@/features/catalog/ui/CategoryMenu'));
export function Shell() {
  const t = useText(),
    user = useSession((s) => s.user),
    lines = useCart((s) => s.lines),
    path = useLocation().pathname;
  const main = useRef<HTMLElement>(null);
  const [palette, setPalette] = useState(false),
    [online, setOnline] = useState(navigator.onLine);
  const [menu, setMenu] = useState(false);
  const wait = useLimit();
  useEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, [path]);
  useEffect(() => {
    const up = () => {
        setOnline(true);
      },
      down = () => {
        setOnline(false);
      };
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((v) => !v);
      }
    };
    document.addEventListener('keydown', shortcut);
    for (const bus of [window, traffic]) {
      bus.addEventListener('online', up);
      bus.addEventListener('offline', down);
    }
    return () => {
      document.removeEventListener('keydown', shortcut);
      for (const bus of [window, traffic]) {
        bus.removeEventListener('online', up);
        bus.removeEventListener('offline', down);
      }
    };
  }, []);
  return (
    <>
      <a className="skip" href="#main">
        {t('Skip to content')}
      </a>
      <header className="mast">
        <div className="mast-inner">
          <Link to="/" className="brand">
            <span>
              <Gem size={24} />
            </span>
            {t('Aghigh')}
            <small>AGHIGH</small>
          </Link>
          <nav>
            <button
              className="nav-button"
              onClick={() => {
                setMenu(true);
              }}
            >
              {t('Categories')}
            </button>
            <Link to="/products" search={{ sort: 'newest' }}>
              {t('Catalog')}
            </Link>
            <Link to="/lobby">{t('Lobby')}</Link>
            {user && <Link to="/orders">{t('Orders')}</Link>}
            {user && user.role !== 'support_agent' && <Link to="/tickets">{t('Tickets')}</Link>}
            {user?.role === 'admin' && <Link to="/admin">{t('Administration')}</Link>}
            {user?.role === 'support_agent' && <Link to="/support">{t('Support desk')}</Link>}
          </nav>
          <div className="actions">
            <button
              title={t('Search')}
              aria-label={t('Search')}
              onClick={() => {
                setPalette(true);
              }}
            >
              <Search />
            </button>
            <button title={t('Language')} aria-label={t('Language')} onClick={toggleLanguage}>
              <Languages />
            </button>
            <button title={t('Theme')} aria-label={t('Theme')} onClick={changeTheme}>
              <Moon />
            </button>
            <Link to={user ? '/account' : '/login'} aria-label={t('Account')}>
              <UserRound />
            </Link>
            <Link className="bag" to="/cart" aria-label={t('Shopping bag')}>
              <ShoppingBag />
              {lines.length > 0 && <b>{lines.length}</b>}
            </Link>
          </div>
        </div>
      </header>
      {!online && (
        <aside className="notice" role="status">
          {t('Connection interrupted')}
        </aside>
      )}
      {wait > 0 && (
        <aside className="notice" role="status">
          {t('Retry in seconds')} · {wait}
        </aside>
      )}
      <main ref={main} id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-foot">
        <Gem size={16} /> AGHIGH{' '}
        <Link to="/products" search={{ sort: 'newest' }}>
          {t('Catalog')}
        </Link>
      </footer>
      {user?.role === 'customer' && (
        <Suspense>
          <Chat />
        </Suspense>
      )}
      {palette && (
        <Suspense>
          <Palette onOpen={setPalette} />
        </Suspense>
      )}
      {menu && (
        <Suspense>
          <CategoryMenu
            close={() => {
              setMenu(false);
            }}
          />
        </Suspense>
      )}
      <ToastHost />
    </>
  );
}
