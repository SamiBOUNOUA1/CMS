'use client';

import type { ReactNode, CSSProperties } from 'react';
import Link from 'next/link';

// Shared primitives for per-module landing pages. Factored out of /home so
// every module dashboard shares the same card/stat vocabulary — add a new
// visual only once.

export function LandingPage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto px-4 py-6 sm:px-6 sm:py-8 ${wide ? 'max-w-[1280px]' : 'max-w-[960px]'}`}>
      {children}
    </div>
  );
}

export function LandingHeader({
  title,
  subtitle,
  color,
  actions,
}: {
  title: string;
  subtitle?: string;
  color?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
      <div className="min-w-0">
        <h1
          className="font-sans text-[26px] font-normal m-0"
          style={{ color: color ?? 'var(--google-text-primary)' }}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 mb-0 text-[13px] text-g-text-2 font-[Roboto,Arial]">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

interface StatTileProps {
  label: string;
  value: ReactNode;
  color?: string;
  href?: string;
}

export function StatTile({ label, value, color, href }: StatTileProps) {
  const inner = (
    <>
      <div
        className="font-sans text-[22px] font-medium"
        style={{ color: color ?? 'var(--google-text-primary)' }}
      >
        {value}
      </div>
      <div className="text-[13px] text-g-text-2 font-[Roboto,Arial] mt-1">{label}</div>
    </>
  );
  const cls = 'flex-[1_1_160px] bg-g-surface border border-g-border rounded-xl px-5 py-4';
  if (href) {
    return (
      <Link href={href} className={`${cls} no-underline`}>
        {inner}
      </Link>
    );
  }
  return <div className={cls}>{inner}</div>;
}

export function StatRow({ children }: { children: ReactNode }) {
  return <div className="flex gap-4 flex-wrap mb-6">{children}</div>;
}

interface WidgetCardProps {
  title: string;
  viewAllHref?: string;
  viewAllLabel?: string;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function WidgetCard({ title, viewAllHref, viewAllLabel = 'View all', children, className, style }: WidgetCardProps) {
  return (
    <section
      className={`bg-g-surface border border-g-border rounded-2xl p-4 sm:p-5 mb-4 shadow-google-1 ${className ?? ''}`}
      style={style}
    >
      <div className="flex items-center justify-between mb-3.5 gap-3">
        <h2 className="font-sans text-[17px] font-medium text-g-text m-0">{title}</h2>
        {viewAllHref && (
          <Link
            href={viewAllHref}
            className="text-[13px] text-google-blue no-underline font-[Roboto,Arial] whitespace-nowrap"
          >
            {viewAllLabel} →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function LandingGrid({ children, sidebar = false }: { children: ReactNode; sidebar?: boolean }) {
  return (
    <div className={sidebar ? 'grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start' : 'grid grid-cols-1 gap-0'}>
      {children}
    </div>
  );
}

export function EmptyWidget({ message }: { message: string }) {
  return (
    <div className="text-g-text-3 text-sm font-[Roboto,Arial] py-3">{message}</div>
  );
}
