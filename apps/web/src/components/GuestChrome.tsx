'use client';

import Link from 'next/link';
import type { BookingSummary } from '@ethiopia-booking/api-types';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/guest/ui';
import { OfflineBanner } from '@/components/system/OfflineBanner';
import { useMerchantSession } from '@/hooks/useMerchantSession';
import { api, getToken } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import './guest/guest.css';

type GuestChromeProps = {
  children: React.ReactNode;
  /** Optional bar under the header, e.g. the venue title bar. */
  bar?: React.ReactNode;
  /** Text for the offline banner on this page (defaults to a generic message). */
  offlineText?: string;
};

function DiscoverLinks({ locale, onDiscover, category }: { locale: string; onDiscover: boolean; category?: string | null }) {
  const t = useTranslations('guest.nav');
  return (
    <>
      <Link href={`/${locale}`} className={onDiscover ? 'is-on' : ''}>
        {t('discover')}
      </Link>
      <Link href={`/${locale}?category=stay`} className={category === 'stay' ? 'is-on' : ''}>
        {t('stays')}
      </Link>
      <Link href={`/${locale}?category=dine`} className={category === 'dine' ? 'is-on' : ''}>
        {t('dining')}
      </Link>
    </>
  );
}

/** Reads ?category= in its own Suspense boundary so pages using the chrome stay statically renderable. */
function CategoryAwareLinks({ locale, onHome, onVenue }: { locale: string; onHome: boolean; onVenue: boolean }) {
  const category = useSearchParams().get('category');
  const active = onHome ? category : null;
  return <DiscoverLinks locale={locale} onDiscover={(onHome && !active) || onVenue} category={active} />;
}

export function GuestChrome({ children, bar, offlineText }: GuestChromeProps) {
  const t = useTranslations('guest.nav');
  const tf = useTranslations('guest.footer');
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const { isLoggedIn, email, ready, logout } = useAuth();
  const { me, status: merchantStatus, role } = useMerchantSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const onHome = pathname === `/${locale}`;
  const onBookings = pathname.includes('/bookings');
  const [upcoming, setUpcoming] = useState<BookingSummary | null>(null);

  // Signed-in guests see their next booking under the header on the home page.
  useEffect(() => {
    const token = getToken();
    if (!onHome || !ready || !isLoggedIn || !token || role !== 'guest') return setUpcoming(null);
    let live = true;
    api
      .listBookings(token, 'upcoming')
      .then((list) => live && setUpcoming(list[0] ?? null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [onHome, ready, isLoggedIn, role]);
  const switchTo = (next: string) => pathname.replace(new RegExp(`^/${locale}`), `/${next}`) || `/${next}`;

  // Any signed-in account can apply to list a property; /merchant routes to apply, pending or the dashboard.
  const merchantLabel =
    merchantStatus === 'approved' || role === 'merchant'
      ? t('myProperties')
      : merchantStatus === 'pending'
        ? t('application')
        : t('listProperty');

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const displayName = me?.fullName || email?.split('@')[0] || '';

  return (
    <div className="g-app">
      <header className="g-top">
        <div className="g-wrap g-top__inner">
          <Link href={`/${locale}`} className="g-logo">
            <span className="g-logo__mark">
              <Icon name="apartment" />
            </span>
            <span className="g-logo__text">Abyssinia Booking</span>
          </Link>
          <nav className="g-nav" aria-label="Main">
            <Suspense fallback={<DiscoverLinks locale={locale} onDiscover={!onBookings && (onHome || pathname.includes('/properties'))} />}>
              <CategoryAwareLinks locale={locale} onHome={onHome} onVenue={pathname.includes('/properties')} />
            </Suspense>
            {ready && isLoggedIn ? (
              <Link href={`/${locale}/bookings`} className={onBookings ? 'is-on' : ''}>
                {t('bookings')}
              </Link>
            ) : (
              <Link href={`/${locale}#how-it-works`}>{t('howItWorks')}</Link>
            )}
            {role !== 'merchant' && role !== 'admin' && (
              <Link href={ready && isLoggedIn ? `/${locale}/merchant` : `/${locale}/register?portal=merchant`}>{merchantLabel}</Link>
            )}
          </nav>
          <div className="g-top__right">
            <div className="g-lang" role="group" aria-label="Language">
              <Icon name="translate" />
              <Link href={switchTo('en')} className={locale === 'en' ? 'is-on' : ''} lang="en">
                EN
              </Link>
              <span aria-hidden>/</span>
              <Link href={switchTo('am')} className={locale === 'am' ? 'is-on' : ''} lang="am">
                አማ
              </Link>
            </div>
            {ready && isLoggedIn && (role === 'merchant' || role === 'admin') && (
              <Link href={`/${locale}/${role === 'admin' ? 'admin' : 'merchant'}`} className="g-btn g-btn--ghost g-btn--sm g-portal">
                <Icon name={role === 'admin' ? 'admin_panel_settings' : 'storefront'} />
                {role === 'admin' ? t('admin') : t('merchantPortal')}
              </Link>
            )}
            {ready && isLoggedIn ? (
              <div className="g-account" ref={menuRef}>
                <button
                  type="button"
                  className="g-avatar"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={t('account')}
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  {(displayName[0] ?? '?').toUpperCase()}
                </button>
                {menuOpen && (
                  <div className="g-menu" role="menu">
                    <div className="g-menu__who">
                      <strong>{displayName}</strong>
                      <small>{email}</small>
                    </div>
                    <Link href={`/${locale}/bookings`} role="menuitem" onClick={() => setMenuOpen(false)}>
                      <Icon name="event_available" />
                      {t('bookings')}
                    </Link>
                    {role === 'admin' ? (
                      <Link href={`/${locale}/admin`} role="menuitem" onClick={() => setMenuOpen(false)}>
                        <Icon name="admin_panel_settings" />
                        {t('admin')}
                      </Link>
                    ) : (
                      <Link href={`/${locale}/merchant`} role="menuitem" onClick={() => setMenuOpen(false)}>
                        <Icon name="storefront" />
                        {merchantLabel}
                      </Link>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                    >
                      <Icon name="logout" />
                      {t('signOut')}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <Link href={`/${locale}/login`} className="g-btn g-btn--ghost g-btn--sm g-signin">
                  {t('signIn')}
                </Link>
                <Link href={`/${locale}/register`} className="g-btn g-btn--sm g-signin">
                  {t('register')}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      {upcoming && (
        <div className="g-upcoming">
          <div className="g-wrap">
            <Link href={`/${locale}/bookings/${upcoming.bookingId}`}>
              <Icon name="event_available" />
              {t('upcoming', {
                venue: upcoming.propertyName ?? '',
                date: upcoming.checkIn
                  ? new Date(upcoming.checkIn).toLocaleDateString(locale === 'am' ? 'am-ET' : 'en-US', { month: 'short', day: 'numeric' })
                  : '',
                spot: upcoming.roomName ?? '',
              })}
              <span className="g-upcoming__who" aria-hidden>
                {(displayName[0] ?? '?').toUpperCase()}
              </span>
            </Link>
          </div>
        </div>
      )}
      <OfflineBanner context={offlineText} />
      {bar}
      <div className="g-main">{children}</div>
      <footer className="g-foot">
        <div className="g-wrap g-foot__inner">
          <span>{tf('copy', { year: new Date().getFullYear() })}</span>
          <nav aria-label="Footer">
            <Link href={`/${locale}?category=stay`}>{tf('stays')}</Link>
            <Link href={`/${locale}?category=dine`}>{tf('dining')}</Link>
            <a href="mailto:support@abyssiniabooking.com">{tf('help')}</a>
            <Link href={`/${locale}`}>{tf('terms')}</Link>
            <Link href={`/${locale}`}>{tf('privacy')}</Link>
            <Link href={`/${locale}/merchant`}>{t('listProperty')}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
