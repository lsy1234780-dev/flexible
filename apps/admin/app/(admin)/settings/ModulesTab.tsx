'use client';

import { useState } from 'react';
import { setModuleEnabled } from '@/actions/modules';
import Panel from '@/components/Panel';
import { MODULE_CATALOG, type ModuleInfo } from '@/lib/modules';
import { cn } from '@/lib/utils';
import { useSettingsAction } from './useSettingsAction';

/** 워크스페이스에서 쓸 기능을 켜고 끄는 탭. 누르는 즉시 저장된다. */
export default function ModulesTab({ enabledModules }: { enabledModules: string[] }) {
  const { isPending, run } = useSettingsAction();
  const [enabled, setEnabled] = useState<Set<string>>(new Set(enabledModules));

  const mark = (key: string, on: boolean) => setEnabled((prev) => {
    const next = new Set(prev);
    if (on) next.add(key); else next.delete(key);
    return next;
  });

  function toggle(m: ModuleInfo, on: boolean) {
    mark(m.key, on); // 먼저 바꿔 보이고, 실패하면 되돌린다
    run(() => setModuleEnabled(m.key, on), `${m.label} 기능을 ${on ? '켰습니다' : '껐습니다'}`, undefined, () => mark(m.key, !on));
  }

  const optional = MODULE_CATALOG.filter((m) => m.tier === 'optional' && !m.comingSoon);
  const names = (list: ModuleInfo[]) => list.map((m) => m.label).join(', ');

  return (
    <Panel title="사용할 기능" caption="끄면 관련 메뉴가 사라집니다. 데이터는 지워지지 않습니다.">
      <ul className="grid gap-x-10 md:grid-cols-2">
        {optional.map((m) => {
          const on = enabled.has(m.key);
          return (
            <li key={m.key} className="flex min-h-16 items-center justify-between gap-4 border-b border-gray-100 py-2">
              <div className="min-w-0">
                <p id={`module-${m.key}`} className="text-sm font-medium text-gray-900">{m.label}</p>
                <p className="text-[13px] break-keep text-gray-500">{m.description}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-labelledby={`module-${m.key}`}
                disabled={isPending}
                onClick={() => toggle(m, !on)}
                className="flex h-11 flex-shrink-0 items-center disabled:opacity-60"
              >
                <span className={cn('relative h-6 w-11 rounded-full transition-colors', on ? 'bg-primary' : 'bg-gray-300')}>
                  <span className={cn('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[13px] break-keep text-gray-500">
        {names(MODULE_CATALOG.filter((m) => m.tier === 'core'))} 기능은 항상 켜져 있습니다.
        {' '}{names(MODULE_CATALOG.filter((m) => m.comingSoon))} 기능은 준비 중입니다.
      </p>
    </Panel>
  );
}
