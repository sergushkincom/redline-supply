'use client';

import { Boxes, House, Menu, PieChart, Send, Building2, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SiteFooter } from '@/components/site-footer';
import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';
import { tabTitle } from '@/lib/page-title';
import { useDemo } from '@/lib/store';
import type { Role } from '@/lib/types';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/', key: 'home' as const, icon: House },
  { href: '/suppliers', key: 'suppliers' as const, icon: Building2 },
  { href: '/articles', key: 'articles' as const, icon: Boxes },
  { href: '/requests', key: 'requests' as const, icon: Send },
  { href: '/reports/cbam', key: 'reports' as const, icon: PieChart },
];

function active(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href.startsWith('/reports')) return pathname.startsWith('/reports');
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const role = useDemo((state) => state.role);
  const locale = useDemo((state) => state.locale);
  const notice = useDemo((state) => state.notice);
  const data = useDemo((state) => state.data);
  const setRole = useDemo((state) => state.setRole);
  const setLocale = useDemo((state) => state.setLocale);
  const reset = useDemo((state) => state.reset);
  const clearNotice = useDemo((state) => state.clearNotice);
  const [menuOpen, setMenuOpen] = useState(false);
  // Below md (768px) the sidebar is a drawer. On desktop this flag is ignored.
  const [navOpen, setNavOpen] = useState(false);
  const closeNavRef = useRef<HTMLButtonElement>(null);
  const user = data.users.find((item) => item.role === role) ?? data.users[0];

  useEffect(() => {
    // zustand leaves `persist` out when the browser blocks site data. The demo then runs without saving.
    const persist = useDemo.persist as typeof useDemo.persist | undefined;
    void persist?.rehydrate()?.catch(() => {
      persist.clearStorage();
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // The built files carry English titles. The tab follows the chosen language here,
  // and keeps it when a new screen brings its own English title in.
  const title = tabTitle(pathname, locale, data);
  useEffect(() => {
    function apply() {
      if (document.title !== title) document.title = title;
    }
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [title]);

  useEffect(() => {
    if (!navOpen) return;
    closeNavRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setNavOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);

  function chooseRole(next: Role) {
    setRole(next);
    if (pathname.includes('/review')) return;
    if (next === 'compliance') router.push('/reports/cbam');
    else router.push('/');
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas text-foreground">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:px-3 focus:py-2">
        {t(locale, 'skip')}
      </a>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          id="app-nav"
          className={cn(
            'fixed inset-y-0 left-0 z-50 w-[280px] max-w-[85vw] shrink-0 flex-col overflow-y-auto bg-nav max-md:shadow-[0_8px_24px_#10182826] md:static md:z-auto md:w-[240px] md:max-w-none md:overflow-visible',
            navOpen ? 'flex' : 'hidden md:flex',
          )}
        >
          <div className="flex items-center gap-2 px-3 py-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-brand-fill text-[13px] font-semibold text-white">R</span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] leading-5 font-medium">{t(locale, 'product')}</span>
              <span className="block truncate text-[12px] leading-4 text-tertiary">{t(locale, 'workspace')}</span>
            </span>
            <button
              ref={closeNavRef}
              type="button"
              className="ml-auto flex size-8 shrink-0 items-center justify-center rounded-[6px] text-tertiary hover:bg-white/60 md:hidden"
              aria-label={t(locale, 'closeNav')}
              onClick={() => setNavOpen(false)}
            >
              <X size={16} aria-hidden />
            </button>
          </div>
          <form
            className="px-3"
            onSubmit={(event) => {
              event.preventDefault();
              setNavOpen(false);
              const query = new FormData(event.currentTarget).get('q');
              router.push(`/suppliers?q=${encodeURIComponent(String(query ?? ''))}`);
            }}
          >
            <input
              name="q"
              aria-label={t(locale, 'searchSuppliers')}
              placeholder={t(locale, 'search')}
              className="h-[34px] w-full rounded-[6px] border border-line-strong bg-white px-3 text-[13px] outline-none"
            />
          </form>
          <nav className="mt-4 px-2" aria-label={t(locale, 'groupSupply')}>
            <p className="px-2 pb-1 text-[11px] leading-4 font-medium tracking-[0.06em] text-tertiary">{t(locale, 'groupSupply')}</p>
            <ul className="flex flex-col gap-0.5">
              {NAV.map((item) => {
                const Icon = item.icon;
                const on = active(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        'flex h-9 items-center gap-2 rounded-[8px] px-2 text-[13px] leading-[18px]',
                        on ? 'bg-brand-soft font-medium text-brand' : 'text-secondary hover:bg-white/60',
                      )}
                      aria-current={on ? 'page' : undefined}
                      onClick={() => setNavOpen(false)}
                    >
                      <Icon size={16} aria-hidden />
                      {t(locale, item.key)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="mt-auto border-t border-line/70 p-3">
            <button type="button" className="flex w-full items-center gap-2 rounded-[8px] p-1 text-left hover:bg-white/60" onClick={() => setMenuOpen((value) => !value)} aria-expanded={menuOpen}>
              <span className="sr-only">{t(locale, 'menu')}: </span>
              <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-white text-[12px] font-medium text-brand">
                {user?.name.slice(0, 1)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] leading-[18px]">{user?.name}</span>
                <span className="block truncate text-[12px] leading-4 text-tertiary">{t(locale, role)}</span>
              </span>
            </button>
            {menuOpen ? (
              <div className="mt-2 rounded-[8px] bg-white p-2 shadow-card">
                <p className="px-1 text-[12px] leading-4 text-tertiary">{t(locale, 'resetHint')}</p>
                <Button
                  variant="secondary"
                  className="mt-2 w-full"
                  data-testid="reset-demo"
                  onClick={() => {
                    reset();
                    setMenuOpen(false);
                    setNavOpen(false);
                    router.push('/');
                  }}
                >
                  {t(locale, 'reset')}
                </Button>
              </div>
            ) : null}
          </div>
        </aside>
        {navOpen ? (
          <button type="button" className="fixed inset-0 z-40 bg-[#191919]/30 md:hidden" aria-label={t(locale, 'closeNav')} tabIndex={-1} onClick={() => setNavOpen(false)} />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Phone: menu + logo + language on one row, roles in a scrollable row below. Desktop: one right-aligned row, as before. */}
          <header className="shrink-0 px-4 md:flex md:h-12 md:items-center md:justify-end md:gap-3">
            <div className="flex h-12 items-center gap-2 md:contents">
              <button
                type="button"
                className="flex size-8 shrink-0 items-center justify-center rounded-[6px] text-secondary hover:bg-white/60 md:hidden"
                aria-label={t(locale, 'openNav')}
                aria-expanded={navOpen}
                aria-controls="app-nav"
                onClick={() => setNavOpen(true)}
              >
                <Menu size={18} aria-hidden />
              </button>
              <span className="flex min-w-0 items-center gap-2 md:hidden">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-brand-fill text-[12px] font-semibold text-white" aria-hidden>R</span>
                <span className="truncate text-[14px] leading-5 font-medium">{t(locale, 'product')}</span>
              </span>
              <div className="ml-auto flex shrink-0 items-center gap-1 text-[12px] leading-4 font-medium md:ml-0" role="group" aria-label={t(locale, 'language')}>
                {(['en', 'de'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setLocale(item)}
                    className={cn('rounded-[6px] px-2 py-1', locale === item ? 'bg-white text-brand' : 'text-tertiary')}
                    aria-pressed={locale === item}
                  >
                    {item.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="-mx-4 overflow-x-auto px-4 pt-0.5 pb-2 [scrollbar-width:none] md:mx-0 md:overflow-visible md:p-0">
              <div className="flex w-max rounded-[8px] bg-white p-0.5 shadow-card" role="radiogroup" aria-label={t(locale, 'roleSwitch')} data-testid="role-switcher">
                {(['buyer', 'compliance', 'head'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="radio"
                    aria-checked={role === item}
                    onClick={() => chooseRole(item)}
                    className={cn('h-7 shrink-0 rounded-[6px] px-2 text-[12px] leading-4 font-medium whitespace-nowrap', role === item ? 'bg-brand-soft text-brand' : 'text-secondary')}
                  >
                    {t(locale, item)}
                  </button>
                ))}
              </div>
            </div>
          </header>
          {notice ? (
            <div className="mx-3 mb-2 flex items-center justify-between rounded-[8px] bg-white px-3 py-2 text-[13px] shadow-card" role="status">
              <span>{t(locale, notice === 'applied' ? 'appliedNotice' : notice === 'reminded' ? 'remindedNotice' : notice === 'sent' ? 'sentNotice' : 'resetHint')}</span>
              <button type="button" className="text-tertiary" onClick={clearNotice}>
                {t(locale, 'close')}
              </button>
            </div>
          ) : null}
          <main id="content" className="min-h-0 flex-1 px-3 pb-3">
            {children}
          </main>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
