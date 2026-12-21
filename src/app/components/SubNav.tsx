'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useLanguage } from '@/lib/LanguageContext';
import { useUser } from '@/lib/UserContext';
import { getActiveModule, localized } from '@/lib/modules';

export default function SubNav() {
  const pathname = usePathname();
  const { lang } = useLanguage();
  const { modules, perms } = useUser();

  const { activeModule, visibleSubRoutes } = getActiveModule(modules, perms, pathname);

  return (
    <div
      className="subnav-bar fixed top-16 start-0 end-0 h-10 z-[39] flex items-stretch overflow-x-auto overflow-y-hidden bg-g-surface border-b border-g-border"
      style={{ scrollbarWidth: 'none' } as React.CSSProperties}
    >
      {visibleSubRoutes.map(sr => {
        const label = localized(sr, 'label', lang);
        const isActive = pathname === sr.href || pathname.startsWith(sr.href + '/');
        const color = activeModule?.color ?? '#1a73e8';
        return (
          <Link
            key={sr.href}
            href={sr.href}
            className="px-4 inline-flex items-center no-underline font-sans text-[13px] whitespace-nowrap transition-[color,border-color] duration-150 flex-shrink-0"
            style={{
              color: isActive ? color : 'var(--google-text-secondary)',
              borderBottom: isActive ? `2px solid ${color}` : '2px solid transparent',
              fontWeight: isActive ? 600 : 400,
            }}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
