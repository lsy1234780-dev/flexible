'use client';

import { useTransition } from 'react';
import { LogOut } from 'lucide-react';
import { signOut } from '@/actions/auth';

export function LogoutButton() {
  const [isPending, startTransition] = useTransition();

  return (
    <button
      onClick={() => startTransition(() => signOut())}
      disabled={isPending}
      aria-label="로그아웃"
      className="flex h-12 w-12 items-center justify-center text-white/80 active:text-white"
      title="로그아웃"
    >
      <LogOut size={20} />
    </button>
  );
}
