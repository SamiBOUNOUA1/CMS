'use client';

import { useT } from '@/lib/LanguageContext';

interface Props {
  /** GET endpoint returning the document as UBL 2.1 XML (attachment). */
  href: string;
  buttonStyle?: React.CSSProperties;
}

/** Downloads an order / quote / invoice as OASIS UBL 2.1 XML for import into other platforms. */
export default function UblExportButton({ href, buttonStyle }: Props) {
  const t = useT();
  return (
    <a
      href={href}
      download
      title={t.common?.exportUblHint}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'var(--google-surface)', color: '#1a73e8',
        border: '1px solid var(--google-border)', borderRadius: 8, padding: '9px 19px', fontSize: 14,
        fontFamily: "'Google Sans', Arial", fontWeight: 500, cursor: 'pointer', textDecoration: 'none', whiteSpace: 'nowrap',
        ...buttonStyle,
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <path d="m7 10 5 5 5-5" />
        <path d="M12 15V3" />
      </svg>
      {t.common?.exportUbl ?? 'Export UBL (XML)'}
    </a>
  );
}
