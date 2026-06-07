'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/ativos', label: 'Ativos' },
  { href: '/pagamentos', label: 'Pagamentos' },
] as const;

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav className="border-b">
      <div className="container mx-auto flex h-14 items-center gap-1">
        <span className="mr-4 font-mono text-sm font-bold tracking-tight">
          assets-db
        </span>
        {LINKS.map((l) => {
          const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
