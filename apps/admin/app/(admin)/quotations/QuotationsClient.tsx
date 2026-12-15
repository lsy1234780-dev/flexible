'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import Link from 'next/link';
import { Plus, Download, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { type ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { updateQuotationStatus, deleteQuotation } from '@/actions/quotations';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import dayjs from 'dayjs';
import type { Quotation } from '@/types/database';
import { confirmDialog } from '@/lib/confirmDialog';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import SearchInput from '@/components/SearchInput';
import { QUOTATION_STATUSES, QUOTATION_STATUS_LABEL, QUOTATION_STATUS_VARIANT, type QuotationStatus } from './quotationStatus';

interface Props { quotations: Quotation[]; }

export default function QuotationsClient({ quotations }: Props) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [qStatusFilter, setQStatusFilter] = useState<QuotationStatus | null>(null);

  const filteredQuotations = useMemo(() => {
    let result = quotations;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter((item) =>
        item.number.toLowerCase().includes(q) ||
        (item.companies?.name ?? '').toLowerCase().includes(q),
      );
    }
    if (qStatusFilter) {
      result = result.filter((item) => item.status === qStatusFilter);
    }
    return result;
  }, [quotations, search, qStatusFilter]);

  async function handleStatusChange(id: string, status: Quotation['status']) {
    setPendingId(id);
    const result = await updateQuotationStatus(id, status);
    if (result.error) toast.error(result.error);
    else { toast.success('상태 변경됨'); router.refresh(); }
    setPendingId(null);
  }

  async function handleDownload(id: string, number: string) {
    const res = await fetch(`/api/quotations/${id}/pdf`);
    if (!res.ok) { toast.error('PDF 생성 실패'); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `견적서_${number}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDelete(id: string, number: string) {
    if (!await confirmDialog(`견적서 ${number}을(를) 삭제하시겠습니까?`)) return;
    setDeletingId(id);
    const result = await deleteQuotation(id);
    if (result.error) toast.error(result.error);
    else { toast.success('삭제되었습니다'); router.refresh(); }
    setDeletingId(null);
  }

  function renderActions(q: Quotation) {
    return (
      <div className="flex justify-end gap-2">
        <Select
          value={q.status}
          onValueChange={(v) => handleStatusChange(q.id, v as QuotationStatus)}
          disabled={pendingId === q.id}
        >
          <SelectTrigger aria-label={`${q.number} 상태 변경`} className="!h-11 w-24 text-[13px] md:!h-8"><SelectValue /></SelectTrigger>
          <SelectContent>
            {QUOTATION_STATUSES.map((s) => <SelectItem key={s} value={s}>{QUOTATION_STATUS_LABEL[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" className="h-11 md:h-8" onClick={() => handleDownload(q.id, q.number)}>
          <Download size={14} /> PDF
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`${q.number} 삭제`}
          className="h-11 w-11 text-gray-500 hover:bg-red-50 hover:text-red-700 md:h-8 md:w-8"
          onClick={() => handleDelete(q.id, q.number)}
          disabled={deletingId === q.id}
        >
          <Trash2 size={15} />
        </Button>
      </div>
    );
  }

  const columns: ColumnDef<Quotation, unknown>[] = [
    {
      id: 'company',
      header: '거래처',
      accessorFn: (row) => row.companies?.name ?? '',
      cell: ({ row }) => (
        row.original.companies ? (
          <Link href={`/companies/${row.original.companies.id}`} className="font-medium text-gray-900 hover:text-blue-700 hover:underline">
            {row.original.companies.name}
          </Link>
        ) : '-'
      ),
    },
    {
      accessorKey: 'number',
      header: '견적번호',
      cell: ({ row }) => (
        <Link href={`/quotations/${row.original.id}`} className="font-medium text-blue-700 hover:underline">{row.original.number}</Link>
      ),
    },
    {
      accessorKey: 'status',
      header: '상태',
      cell: ({ row }) => (
        <Badge variant={QUOTATION_STATUS_VARIANT[row.original.status]}>{QUOTATION_STATUS_LABEL[row.original.status]}</Badge>
      ),
    },
    {
      accessorKey: 'issued_at',
      header: '발행일',
      cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.issued_at).format('YYYY.MM.DD')}</span>,
    },
    {
      id: 'issued_by',
      header: '발행인',
      accessorFn: (row) => row.issued_by ?? '',
      cell: ({ row }) => <span className="text-gray-600">{row.original.issued_by ? row.original.issued_by.split('@')[0] : '-'}</span>,
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">관리</span>,
      enableSorting: false,
      cell: ({ row }) => renderActions(row.original),
    },
  ];

  const draftCount = quotations.filter((q) => q.status === 'draft').length;
  const sentCount = quotations.filter((q) => q.status === 'sent').length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">견적서</h1>
        <Button className="h-11 sm:h-9" onClick={() => router.push('/quotations/new')}>
          <Plus size={16} /> 견적서 작성
        </Button>
      </div>

      <HeroPanel
        label="답을 기다리는 견적"
        headline={`${sentCount}건`}
        note={draftCount > 0 ? `아직 보내지 않은 초안이 ${draftCount}건 있습니다` : '보내지 않은 초안은 없습니다'}
      >
        <HeroCounts
          label="견적서 상태"
          value={qStatusFilter}
          onSelect={(status) => setQStatusFilter(status === qStatusFilter ? null : status)}
          items={QUOTATION_STATUSES.map((key) => ({ key, label: QUOTATION_STATUS_LABEL[key], count: quotations.filter((q) => q.status === key).length }))}
        />
      </HeroPanel>

      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="견적번호 또는 거래처 검색" className="flex-1" />
        {qStatusFilter && (
          <Button variant="ghost" className="h-11 shrink-0 text-blue-700 sm:h-9" onClick={() => setQStatusFilter(null)}>전체 보기</Button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <DataTable
          columns={columns}
          data={filteredQuotations}
          emptyMessage={search || qStatusFilter ? '조건에 맞는 견적서가 없습니다' : '견적서가 없습니다'}
          renderCard={(q) => (
            <>
              <Link href={`/quotations/${q.id}`} className="block">
                <span className="flex items-center justify-between gap-3">
                  <span className="truncate font-medium text-gray-900">{q.companies?.name ?? '-'}</span>
                  <Badge variant={QUOTATION_STATUS_VARIANT[q.status]}>{QUOTATION_STATUS_LABEL[q.status]}</Badge>
                </span>
                <span className="mt-1 block text-[13px] text-gray-500">
                  <span className="font-medium text-blue-700">{q.number}</span>, {dayjs(q.issued_at).format('M월 D일')} {q.issued_by?.split('@')[0]}
                </span>
              </Link>
              <div className="mt-2">{renderActions(q)}</div>
            </>
          )}
        />
      </div>
    </div>
  );
}
