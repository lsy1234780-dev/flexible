'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { History, PackageCheck, PackageOpen, ScanBarcode } from 'lucide-react';

const TABS = [
  { href: '/receiving', label: '입고', icon: PackageOpen },
  { href: '/delivery', label: '출고', icon: PackageCheck },
  { href: '/scan', label: '수동 입출고', icon: ScanBarcode },
  { href: '/history', label: '처리 이력', icon: History },
];

/** 화면 아래 네 칸 메뉴. */
export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="메뉴" className="grid flex-none grid-cols-4 border-t border-line bg-deep px-1 pb-[env(safe-area-inset-bottom)]">
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`flex h-18 flex-col items-center justify-center gap-1 text-[13px] font-medium transition-colors ${active ? 'text-white' : 'text-soft active:text-white'}`}
          >
            <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${active ? 'bg-blue-600' : ''}`}>
              <Icon size={22} />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
