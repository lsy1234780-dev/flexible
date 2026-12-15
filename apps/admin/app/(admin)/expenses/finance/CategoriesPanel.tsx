'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Panel from '@/components/Panel';
import { createExpenseCategory, deleteExpenseCategory, type ExpenseCategory } from '@/actions/expenses';

/** 경비를 적을 때 고르는 항목. */
export default function CategoriesPanel({ categories }: { categories: ExpenseCategory[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState('');

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { toast.error('항목 이름을 입력하세요'); return; }
    startTransition(async () => {
      const res = await createExpenseCategory(name);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('경비 항목을 추가했습니다');
      setName('');
      router.refresh();
    });
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const res = await deleteExpenseCategory(id);
      if (res?.error) toast.error(res.error);
      else router.refresh();
    });
  }

  return (
    <Panel title="경비 항목" caption="쓰고 있는 항목은 지울 수 없습니다" className="max-w-2xl">
      <form onSubmit={handleAdd} className="flex gap-2">
        <Input aria-label="새 항목 이름" value={name} onChange={(e) => setName(e.target.value)} placeholder="예) 교육비" className="h-11 sm:h-9" />
        <Button type="submit" className="h-11 sm:h-9" disabled={isPending || !name.trim()}>추가</Button>
      </form>
      <ul className="mt-3 divide-y divide-gray-100">
        {categories.map((c) => (
          <li key={c.id} className="flex min-h-11 items-center justify-between gap-3">
            <span className="text-sm text-gray-900">{c.name}</span>
            <Button variant="ghost" size="icon" aria-label={`${c.name} 삭제`} className="-mr-2 h-11 w-11 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8" disabled={isPending} onClick={() => handleDelete(c.id)}>
              <Trash2 size={16} />
            </Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
