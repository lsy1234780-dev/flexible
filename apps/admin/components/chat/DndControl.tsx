'use client';

// 알림 일시중지(DND) — 채팅 사이드바 헤더의 작은 컨트롤.
// 켜져 있으면 그 시각까지 모든 푸시가 스킵된다 (notification_settings.dnd_until, 096).

import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { MoonStar } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getDndUntil, setDndUntil } from '@/actions/push';

export default function DndControl() {
  const [until, setUntil] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    getDndUntil().then(setUntil).catch(() => {});
  }, []);

  const active = until != null && dayjs(until).isAfter(dayjs());

  async function apply(next: string | null, label: string) {
    setOpen(false);
    const res = await setDndUntil(next);
    if (res?.error) { toast.error(res.error); return; }
    setUntil(next);
    toast.success(label);
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn('flex h-11 w-11 items-center justify-center rounded-lg transition-colors hover:bg-[#e6ebf4] md:h-8 md:w-8', active ? 'text-amber-700' : 'text-gray-500 hover:text-gray-900')}
        aria-label={active ? '알림 일시중지 중' : '알림 일시중지'}
        aria-expanded={open}
        title={active ? `알림 일시중지 중 (${dayjs(until).format('HH:mm')}까지)` : '알림 일시중지'}
      >
        <MoonStar size={16} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute top-full right-0 z-20 mt-1 w-48 rounded-xl bg-white p-1.5 shadow-xl">
            <p className="px-2.5 py-1.5 text-[13px] text-gray-500">
              {active ? `${dayjs(until).format('HH:mm')}까지 알림을 받지 않습니다` : '얼마 동안 알림을 끌까요?'}
            </p>
            <button
              onClick={() => apply(dayjs().add(1, 'hour').toISOString(), '1시간 동안 알림을 끕니다')}
              className="flex h-11 w-full items-center rounded-md px-2.5 text-left text-sm text-gray-800 hover:bg-[#f5f7fb] sm:h-9"
            >
              1시간
            </button>
            <button
              onClick={() => apply(dayjs().endOf('day').toISOString(), '오늘 하루 알림을 끕니다')}
              className="flex h-11 w-full items-center rounded-md px-2.5 text-left text-sm text-gray-800 hover:bg-[#f5f7fb] sm:h-9"
            >
              오늘 하루
            </button>
            {active && (
              <button
                onClick={() => apply(null, '알림을 다시 받습니다')}
                className="flex h-11 w-full items-center rounded-md px-2.5 text-left text-sm font-medium text-blue-700 hover:bg-[#f5f7fb] sm:h-9"
              >
                지금부터 다시 받기
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
