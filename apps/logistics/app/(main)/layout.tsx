import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import BottomNav from '@/components/BottomNav';
import { LogoutButton } from './LogoutButton';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col bg-ink font-[Pretendard_Variable,Pretendard,sans-serif] text-white">
      <header className="header-surface flex h-14 flex-none items-center justify-between pr-1 pl-4">
        <span className="text-base font-semibold tracking-tight">Flexible 물류</span>
        <LogoutButton />
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      <BottomNav />
    </div>
  );
}
