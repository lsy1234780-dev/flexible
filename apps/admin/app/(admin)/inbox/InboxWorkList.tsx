'use client';

// 처리할 일 — getUrgentItems()가 만드는 실제 ERP 업무(승인·수주·견적·A/S·재고·경비).
// 데이터/판정은 dashboard.ts가 이미 하고, 여기선 묶기·표시·이동만.

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import EmptyState from '@/components/EmptyState';
import { WORK_KIND_LABEL, type WorkItem, type WorkKind } from './inboxWork';

const INITIAL_COUNT = 8;

interface Props {
  items: WorkItem[];
  kind: WorkKind | null;
  onClearKind: () => void;
}

export default function InboxWorkList({ items, kind, onClearKind }: Props) {
  const [expanded, setExpanded] = useState(false);
  const matched = kind ? items.filter((i) => i.kind === kind) : items;
  const shown = expanded || kind ? matched : matched.slice(0, INITIAL_COUNT);
  const hiddenCount = matched.length - shown.length;
  const groups = [
    { key: 'high', label: '급한 일', rows: shown.filter((i) => i.level === 'high') },
    { key: 'medium', label: '이어서 할 일', rows: shown.filter((i) => i.level !== 'high') },
  ].filter((g) => g.rows.length > 0);

  return (
    <section id="inbox-work" className="scroll-mt-20 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold tracking-tight text-gray-900">
          {kind ? `처리할 일: ${WORK_KIND_LABEL[kind]}` : '처리할 일'}
        </h2>
        {kind && (
          <button type="button" onClick={onClearKind} className="-my-3 min-h-11 text-[13px] font-medium text-blue-700 hover:text-blue-900">
            전체 보기
          </button>
        )}
      </div>

      {matched.length === 0 && (
        <EmptyState title="처리할 일이 없습니다" description="승인 요청이나 오래 밀린 업무가 생기면 여기에 나타납니다." className="py-8" />
      )}

      {groups.map((group) => (
        <div key={group.key} className="mt-4">
          <h3 className={group.key === 'high' ? 'text-[13px] font-semibold text-red-700' : 'text-[13px] font-medium text-gray-500'}>
            {group.label}
          </h3>
          <ul className="mt-1 divide-y divide-gray-100">
            {group.rows.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-[#f5f7fb]">
                  <span className="w-9 flex-shrink-0 text-[13px] font-medium text-gray-500">{WORK_KIND_LABEL[item.kind]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900">{item.label}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-gray-500">{item.sub}</span>
                  </span>
                  <ChevronRight size={16} className="flex-shrink-0 text-gray-300 transition-colors group-hover:text-gray-600" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {hiddenCount > 0 && (
        <button type="button" onClick={() => setExpanded(true)} className="mt-2 min-h-11 w-full rounded-lg text-sm font-medium text-gray-600 hover:bg-[#f5f7fb] hover:text-gray-900">
          {hiddenCount}건 더 보기
        </button>
      )}
    </section>
  );
}
