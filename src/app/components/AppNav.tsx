'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useLanguage } from '@/lib/LanguageContext';
import { useTheme } from '@/lib/ThemeContext';
import { useUser } from '@/lib/UserContext';
import ThemeSwitch, { THEME_OPTIONS } from './ThemeSwitch';
import NotificationBell from './NotificationBell';
import { localized } from '@/lib/modules';

const ModuleClipboardIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M19 3h-4.18C14.4 1.84 13.3 1 12 1c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm2 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
  </svg>
);

const ModuleWarehouseIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35zM12 4.44L6.08 6.8H17.92L12 4.44zM4 20h16V8.8H4V20zm3-8h10v2H7v-2zm0 4h7v2H7v-2z" />
  </svg>
);

const ModuleCheckSquareIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 14l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
  </svg>
);

const ModuleWashingMachineIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-6 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm3-12H9V5h6v2zm-3 4c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
  </svg>
);

const ModuleChefHatIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2a5 5 0 0 0-5 5 5 5 0 0 0 .93 2.89A4 4 0 0 0 5 13.5V15h14v-1.5a4 4 0 0 0-2.93-3.61A5 5 0 0 0 17 7a5 5 0 0 0-5-5zm-5 14v1a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-1H7z"/>
  </svg>
);

const ModuleBarChartIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M4 20V10h4v10H4zm6 0V4h4v16h-4zm6 0v-7h4v7h-4z" />
  </svg>
);

const ModuleLifeBuoyIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm7.46 7.12l-2.78 1.15a4.982 4.982 0 0 0-2.95-2.94l1.15-2.78c2.1.8 3.77 2.47 4.58 4.57zM12 15c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zM9.13 4.54l1.17 2.78a5 5 0 0 0-2.98 2.97L4.54 9.13a7.984 7.984 0 0 1 4.59-4.59zM4.54 14.87l2.78-1.15a4.968 4.968 0 0 0 2.97 2.96l-1.17 2.78a7.996 7.996 0 0 1-4.58-4.59zm10.34 4.59l-1.15-2.78a4.978 4.978 0 0 0 2.95-2.97l2.78 1.17a8.007 8.007 0 0 1-4.58 4.58z"/>
  </svg>
);

const MODULE_ICON_MAP: Record<string, () => JSX.Element> = {
  ClipboardList: ModuleClipboardIcon,
  Warehouse: ModuleWarehouseIcon,
  CheckSquare: ModuleCheckSquareIcon,
  WashingMachine: ModuleWashingMachineIcon,
  ChefHat: ModuleChefHatIcon,
  BarChart: ModuleBarChartIcon,
  LifeBuoy: ModuleLifeBuoyIcon,
};

const GearIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7.02 7.02 0 0 0-1.62-.94l-.36-2.54A.484.484 0 0 0 14 2h-4c-.25 0-.46.18-.49.42l-.36 2.54a7.37 7.37 0 0 0-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.36 1.04.67 1.62.94l.36 2.54c.05.24.26.42.5.42h4c.25 0 .46-.18.49-.42l.36-2.54a7.37 7.37 0 0 0 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" />
  </svg>
);

const CalendarIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="flex-shrink-0">
    <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-2 .9-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zm-7 5h5v5h-5z" />
  </svg>
);

const BuildingIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="flex-shrink-0">
    <path d="M12 7V3H2v18h20V7H12zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm10 12h-8v-2h2v-2h-2v-2h2v-2h-2V9h8v10zm-2-8h-2v2h2v-2zm0 4h-2v2h2v-2z" />
  </svg>
);

export default function AppNav() {
  const router = useRouter();
  const pathname = usePathname();
  const { lang, switchLanguage, t } = useLanguage();
  const { theme, switchTheme } = useTheme();
  const { user, company, modules, perms, clear } = useUser();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  useEffect(() => { setDrawerOpen(false); }, [pathname]);

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    clear();
    router.push('/login');
    router.refresh();
  };

  const settingsHref = perms.manage_catalog
    ? '/settings/catalog'
    : perms.manage_users
      ? '/settings/users'
      : null;

  const visibleModules = modules.filter(mod =>
    mod.isEnabled && mod.permissions.some(p => perms[p])
  );

  return (
    <>
      {/* Logo */}
      <Link href="/" className="flex items-center gap-2 no-underline me-3 flex-shrink-0">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <rect width="28" height="28" rx="6" fill="#1a73e8" />
          <path d="M8 14h12M14 8v12" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <span className="font-sans text-lg font-normal text-g-text-2 tracking-[-0.01em] whitespace-nowrap">
          Cat<span className="text-google-blue font-medium">ero</span>
        </span>
      </Link>

      {/* Company (tenant) the user is signed in to */}
      {company && (
        <div className="flex items-center gap-2 min-w-0 ps-3 border-s border-g-border h-7" title={company.name}>
          {company.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={company.logoUrl} alt="" className="h-6 w-6 rounded object-contain flex-shrink-0 hidden sm:block" />
          )}
          <span className="font-sans text-[15px] font-medium text-g-text truncate max-w-[140px] sm:max-w-[280px]">
            {company.name}
          </span>
        </div>
      )}

      <div className="flex-1" />

      <div className="flex items-center gap-2 ms-auto">
        {/* Notifications — all screen sizes */}
        {user && <NotificationBell />}

        {/* Theme switcher — desktop only */}
        <div className="hidden sm:flex">
          <ThemeSwitch />
        </div>

        {/* Language switcher — desktop only */}
        <div className="hidden sm:flex rounded-full border border-g-border overflow-hidden flex-shrink-0">
          {(['en', 'fr', 'ar'] as const).map(l => (
            <button
              key={l}
              onClick={() => switchLanguage(l)}
              className="py-1 px-2.5 border-none cursor-pointer text-xs font-sans font-medium transition-[background,color] duration-150"
              style={{
                background: lang === l ? '#1a73e8' : 'transparent',
                color: lang === l ? '#fff' : 'var(--google-text-secondary)',
              }}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>

        {/* Settings gear — desktop only */}
        {settingsHref && user && (
          <Link
            href={settingsHref}
            title={t.nav.settings}
            aria-label={t.nav.settings}
            className="hidden sm:flex w-9 h-9 rounded-full items-center justify-center flex-shrink-0 no-underline transition-[background,color] duration-150"
            style={{
              background: pathname.startsWith('/settings') ? 'var(--google-blue-light)' : 'transparent',
              color: pathname.startsWith('/settings') ? 'var(--google-blue-accent)' : 'var(--google-text-secondary)',
            }}
          >
            <GearIcon />
          </Link>
        )}

        {/* User avatar + dropdown */}
        {user && (
          <div className="relative">
            <button
              onClick={() => setUserMenuOpen(o => !o)}
              className="w-9 h-9 rounded-full border-none cursor-pointer bg-google-blue text-white text-sm font-medium font-sans flex items-center justify-center flex-shrink-0"
              title={user.name}
              aria-label={user.name}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
            >
              {user.name[0].toUpperCase()}
            </button>

            {userMenuOpen && (
              <>
                <div onClick={() => setUserMenuOpen(false)} className="fixed inset-0 z-[99]" />
                <div className="absolute end-0 top-11 z-[100] bg-g-surface rounded-xl border border-g-border overflow-hidden min-w-[200px]"
                  style={{ boxShadow: '0 8px 24px rgba(0,0,0,.18)' }}
                >
                  <div className="px-4 py-3.5 border-b border-g-border">
                    <p className="m-0 font-sans text-sm font-medium text-g-text">{user.name}</p>
                    <p className="m-0 mt-0.5 text-xs text-g-text-2">{user.email}</p>
                    {company && (
                      <p className="m-0 mt-1.5 text-xs text-g-text flex items-center gap-1.5">
                        <BuildingIcon />{company.name}
                      </p>
                    )}
                    <span
                      className="inline-block mt-1.5 rounded-[10px] py-0.5 px-2 text-[11px] font-medium"
                      style={{
                        background: ({ admin: 'var(--google-red-light)', manager: 'var(--google-blue-light)' } as Record<string, string>)[user.role] ?? 'var(--google-bg)',
                        color: ({ admin: 'var(--google-red-accent)', manager: 'var(--google-blue-accent)' } as Record<string, string>)[user.role] ?? 'var(--google-text-secondary)',
                      }}
                    >
                      {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
                    </span>
                  </div>
                  <Link
                    href="/my-calendar"
                    onClick={() => setUserMenuOpen(false)}
                    className="w-full px-4 py-3 border-b border-g-border bg-transparent text-start text-sm text-g-text no-underline cursor-pointer font-sans flex items-center gap-2"
                  >
                    <CalendarIcon />
                    {t.nav.myCalendar}
                  </Link>
                  <Link
                    href="/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="w-full px-4 py-3 border-b border-g-border bg-transparent text-start text-sm text-g-text no-underline cursor-pointer font-sans flex items-center gap-2"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" /></svg>
                    {t.nav.profile}
                  </Link>
                  <button
                    onClick={logout}
                    className="w-full px-4 py-3 border-none bg-transparent text-start text-sm text-google-red cursor-pointer font-sans flex items-center gap-2"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z" /></svg>
                    {t.nav.signOut}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Hamburger — mobile only */}
        <button
          className="flex sm:hidden w-9 h-9 rounded-lg border-none bg-transparent cursor-pointer text-g-text-2 items-center justify-center"
          onClick={() => setDrawerOpen(o => !o)}
          aria-label={t.nav.menu}
          aria-expanded={drawerOpen}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
            <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
          </svg>
        </button>
      </div>

      {/* Mobile drawer */}
      {drawerOpen && (
        <>
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/50 z-[149]"
          />
          <div className="fixed top-0 start-0 bottom-0 w-70 bg-g-surface z-[150] flex flex-col overflow-y-auto"
            style={{ width: 280, boxShadow: '4px 0 20px rgba(0,0,0,.2)' }}
          >
            {/* Drawer header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-g-border">
              <span className="font-sans text-base font-medium text-g-text">{t.nav.menu}</span>
              <button
                onClick={() => setDrawerOpen(false)}
                aria-label={t.nav.close}
                className="border-none bg-transparent cursor-pointer text-g-text-2 p-1"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
              </button>
            </div>

            {/* Module navigation */}
            {visibleModules.length > 0 && (
              <div className="border-t border-g-border">
                {visibleModules.map(mod => {
                  const IconComp = MODULE_ICON_MAP[mod.icon] ?? ModuleClipboardIcon;
                  const isModActive = mod.routes.some(r => pathname.startsWith(r));
                  const modLabel = localized(mod, 'name', lang);
                  const visibleSubRoutes = (mod.subRoutes ?? []).filter(sr =>
                    (!sr.permission || perms[sr.permission]) &&
                    (!sr.anyPermission || sr.anyPermission.some(p => perms[p]))
                  );
                  return (
                    <div key={mod.id}>
                      <Link
                        href={mod.primaryRoute}
                        onClick={() => setDrawerOpen(false)}
                        className="flex items-center gap-3 px-5 py-3.5 no-underline font-sans text-[15px] font-medium"
                        style={{
                          color: isModActive ? mod.color : 'var(--google-text-primary)',
                          background: isModActive ? `${mod.color}12` : 'transparent',
                        }}
                      >
                        <span className="flex items-center flex-shrink-0" style={{ color: mod.color }}>
                          <IconComp />
                        </span>
                        {modLabel}
                      </Link>
                      {visibleSubRoutes.map(sr => {
                        const srLabel = localized(sr, 'label', lang);
                        const srActive = pathname === sr.href || pathname.startsWith(sr.href + '/');
                        return (
                          <Link
                            key={sr.href}
                            href={sr.href}
                            onClick={() => setDrawerOpen(false)}
                            className="block py-2.5 ps-[52px] pe-5 no-underline font-sans text-sm"
                            style={{
                              color: srActive ? mod.color : 'var(--google-text-secondary)',
                              fontWeight: srActive ? 600 : 400,
                              background: srActive ? `${mod.color}14` : 'transparent',
                              borderInlineStart: srActive ? `3px solid ${mod.color}` : '3px solid transparent',
                            }}
                          >
                            {srLabel}
                          </Link>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Settings link in drawer */}
            {settingsHref && user && (
              <Link
                href={settingsHref}
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-3 px-5 py-3.5 font-sans text-[15px] font-medium no-underline border-t border-g-border transition-[background] duration-100"
                style={{
                  color: pathname.startsWith('/settings') ? 'var(--google-blue-accent)' : 'var(--google-text-primary)',
                  background: pathname.startsWith('/settings') ? 'var(--google-blue-light)' : 'transparent',
                }}
              >
                <GearIcon />
                {t.nav.settings}
              </Link>
            )}

            {/* Language switcher in drawer */}
            <div className="px-5 py-3 border-t border-g-border">
              <p className="m-0 mb-2 text-xs text-g-text-3 font-sans font-medium uppercase tracking-[0.05em]">{t.nav.language}</p>
              <div className="flex gap-1.5">
                {(['en', 'fr', 'ar'] as const).map(l => (
                  <button
                    key={l}
                    onClick={() => switchLanguage(l)}
                    className="flex-1 py-2 px-1 rounded-lg cursor-pointer font-sans text-[11px] font-medium flex items-center justify-center transition-[background,color,border-color] duration-150"
                    style={{
                      border: `1px solid ${lang === l ? '#1a73e8' : 'var(--google-border)'}`,
                      background: lang === l ? '#1a73e8' : 'transparent',
                      color: lang === l ? '#fff' : 'var(--google-text-secondary)',
                    }}
                  >
                    {l.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme switcher in drawer */}
            <div className="px-5 py-3 border-t border-g-border">
              <p className="m-0 mb-2 text-xs text-g-text-3 font-sans font-medium uppercase tracking-[0.05em]">{t.nav.theme}</p>
              <div className="flex gap-1.5">
                {THEME_OPTIONS.map(({ value, Icon, labelKey }) => (
                  <button
                    key={value}
                    onClick={() => switchTheme(value)}
                    className="flex-1 py-2 px-1 rounded-lg cursor-pointer font-sans text-[11px] font-medium flex flex-col items-center gap-1 transition-[background,color,border-color] duration-150"
                    style={{
                      border: `1px solid ${theme === value ? '#1a73e8' : 'var(--google-border)'}`,
                      background: theme === value ? '#1a73e8' : 'transparent',
                      color: theme === value ? '#fff' : 'var(--google-text-secondary)',
                    }}
                  >
                    <Icon />
                    {t.nav[labelKey]}
                  </button>
                ))}
              </div>
            </div>

            {/* User info */}
            {user && (
              <div className="border-t border-g-border px-5 py-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-full bg-google-blue text-white flex items-center justify-center text-[15px] font-medium font-sans flex-shrink-0">
                    {user.name[0].toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="m-0 text-sm font-medium text-g-text overflow-hidden text-ellipsis whitespace-nowrap">{user.name}</p>
                    <p className="m-0 mt-px text-xs text-g-text-2 overflow-hidden text-ellipsis whitespace-nowrap">{user.email}</p>
                    {company && (
                      <p className="m-0 mt-1 text-xs text-g-text flex items-center gap-1.5 min-w-0">
                        <BuildingIcon /><span className="overflow-hidden text-ellipsis whitespace-nowrap">{company.name}</span>
                      </p>
                    )}
                  </div>
                </div>
                <Link
                  href="/my-calendar"
                  onClick={() => setDrawerOpen(false)}
                  className="w-full mb-2 p-2.5 border border-g-border rounded-lg bg-transparent text-g-text no-underline cursor-pointer font-sans text-sm font-medium flex items-center justify-center gap-2"
                >
                  <CalendarIcon />
                  {t.nav.myCalendar}
                </Link>
                <Link
                  href="/profile"
                  onClick={() => setDrawerOpen(false)}
                  className="w-full mb-2 p-2.5 border border-g-border rounded-lg bg-transparent text-g-text no-underline cursor-pointer font-sans text-sm font-medium flex items-center justify-center gap-2"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" /></svg>
                  {t.nav.profile}
                </Link>
                <button
                  onClick={logout}
                  className="w-full p-2.5 border border-g-border rounded-lg bg-transparent text-google-red cursor-pointer font-sans text-sm font-medium flex items-center justify-center gap-2"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z" /></svg>
                  {t.nav.signOut}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
