'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { Paperclip, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import Panel from '@/components/Panel';
import {
  getReceiptUrl, removeClaimItem, uploadReceipt,
  type ExpenseCategory, type ExpenseClaim, type ExpenseClaimItem,
} from '@/actions/expenses';
import { formatMoney } from '@/lib/money';
import AddItemDialog from './AddItemDialog';

interface Props {
  claim: ExpenseClaim;
  items: ExpenseClaimItem[];
  categories: ExpenseCategory[];
  /** 작성 중인 본인만 고칠 수 있다 */
  editable: boolean;
}

const METHOD_LABEL: Record<ExpenseClaimItem['payment_method'], string> = { personal: '개인', corporate_card: '법인카드' };
const categoryName = (item: ExpenseClaimItem) => item.expense_categories?.name ?? '기타';

/** 경비로 쓴 내역과 영수증. */
export default function ItemsPanel({ claim, items, categories, editable }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [adding, setAdding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadItemRef = useRef<string | null>(null);

  const missing = items.filter((i) => !i.receipt_path).length;

  function pickReceipt(itemId: string) {
    uploadItemRef.current = itemId;
    fileRef.current?.click();
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    const itemId = uploadItemRef.current;
    if (!file || !itemId) return;
    const fd = new FormData();
    fd.set('file', file);
    fd.set('claimId', claim.id);
    fd.set('itemId', itemId);
    startTransition(async () => {
      const res = await uploadReceipt(fd);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('영수증을 첨부했습니다');
      router.refresh();
    });
  }

  function openReceipt(path: string) {
    startTransition(async () => {
      const url = await getReceiptUrl(path);
      if (!url) { toast.error('영수증을 열 수 없습니다'); return; }
      window.open(url, '_blank');
    });
  }

  function handleRemove(id: string) {
    startTransition(async () => {
      const res = await removeClaimItem(id, claim.id);
      if (res?.error) { toast.error(res.error); return; }
      router.refresh();
    });
  }

  function renderReceipt(item: ExpenseClaimItem) {
    const path = item.receipt_path;
    if (path) return <Button variant="ghost" size="sm" className="-mx-2.5 h-11 text-blue-700 sm:h-8" onClick={() => openReceipt(path)}>영수증 보기</Button>;
    if (!editable) return <span className="text-[13px] text-gray-500">없음</span>;
    return <Button variant="outline" size="sm" className="h-11 sm:h-8" disabled={isPending} onClick={() => pickReceipt(item.id)}><Paperclip size={14} /> 첨부</Button>;
  }

  function renderRemove(item: ExpenseClaimItem) {
    if (!editable) return null;
    return (
      <Button variant="ghost" size="icon" aria-label={`${categoryName(item)} ${formatMoney(Number(item.amount))} 삭제`} className="h-11 w-11 shrink-0 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8" disabled={isPending} onClick={() => handleRemove(item.id)}>
        <Trash2 size={16} />
      </Button>
    );
  }

  const columns: ColumnDef<ExpenseClaimItem, unknown>[] = [
    { accessorKey: 'spent_at', header: '사용일', cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.spent_at).format('MM.DD')}</span> },
    { id: 'category', accessorFn: categoryName, header: '항목', cell: ({ row }) => <span className="font-medium text-gray-900">{categoryName(row.original)}</span> },
    {
      accessorKey: 'merchant',
      header: '사용처',
      cell: ({ row }) => (
        <div className="max-w-56">
          <p className="truncate text-gray-700">{row.original.merchant || '-'}</p>
          <p className="mt-0.5 truncate text-[13px] text-gray-500">{[METHOD_LABEL[row.original.payment_method], row.original.memo].filter(Boolean).join(', ')}</p>
        </div>
      ),
    },
    { id: 'receipt', header: '영수증', enableSorting: false, cell: ({ row }) => renderReceipt(row.original) },
    {
      id: 'amount',
      accessorFn: (i) => Number(i.amount),
      header: () => <span className="block w-full text-right">금액</span>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          <p className="font-medium text-gray-900">{formatMoney(Number(row.original.amount))}</p>
          {row.original.vat_amount !== null && <p className="mt-0.5 text-[13px] text-gray-500">부가세 {formatMoney(Number(row.original.vat_amount))}</p>}
        </div>
      ),
    },
    ...(editable ? [{ id: 'remove', size: 48, enableSorting: false, header: () => <span className="sr-only">삭제</span>, cell: ({ row }) => renderRemove(row.original) } satisfies ColumnDef<ExpenseClaimItem, unknown>] : []),
  ];

  return (
    <Panel
      title="쓴 내역"
      caption={missing > 0 ? `${items.length}건, 영수증 없음 ${missing}건` : `${items.length}건`}
      action={editable && <Button size="sm" className="h-11 sm:h-8" onClick={() => setAdding(true)}><Plus size={14} /> 내역 추가</Button>}
      flush
    >
      <input ref={fileRef} type="file" accept="image/*,.pdf" aria-label="영수증 파일" className="hidden" onChange={handleFile} />
      <DataTable
        columns={columns}
        data={items}
        emptyMessage={editable ? '택시비, 식대처럼 쓴 건마다 하나씩 추가하세요' : '내역이 없습니다'}
        renderCard={(item) => (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-gray-900">{categoryName(item)}</p>
                <p className="mt-0.5 truncate text-[13px] text-gray-500">{[dayjs(item.spent_at).format('MM.DD'), item.merchant, METHOD_LABEL[item.payment_method]].filter(Boolean).join(', ')}</p>
                {item.memo && <p className="mt-0.5 text-[13px] text-gray-500">{item.memo}</p>}
              </div>
              <span className="shrink-0 text-sm font-medium text-gray-900 tabular-nums">{formatMoney(Number(item.amount))}</span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              {item.receipt_path || editable ? renderReceipt(item) : <span className="text-[13px] text-gray-500">영수증 없음</span>}
              {renderRemove(item)}
            </div>
          </div>
        )}
      />
      {adding && <AddItemDialog claim={claim} categories={categories} onClose={() => setAdding(false)} />}
    </Panel>
  );
}
