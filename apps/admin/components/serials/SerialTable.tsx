'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { type ColumnDef, type RowSelectionState } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DataTable, selectColumn } from '@/components/ui/data-table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Pager from '@/components/Pager';
import Panel from '@/components/Panel';
import SearchInput from '@/components/SearchInput';
import UnitBarcodeModal from '@/components/UnitBarcodeModal';
import { getProductSerials, updateManufacturerSerial, updateSerialsStatusBatch, updateSerialStatus } from '@/actions/products';
import { SERIAL_STATUSES, SERIAL_STATUS_LABEL, SERIAL_STATUS_VARIANT } from '@/lib/serialStatus';
import type { SerialStatus } from '@/types/database';
import MakerSerialAssignDialog from './MakerSerialAssignDialog';
import MoveLocationDialog from './MoveLocationDialog';
import { printSerialLabels } from './printSerialLabels';
import UnitBarcodeAssignDialog from './UnitBarcodeAssignDialog';

interface Serial {
  id: string;
  serial_number: number;
  unit_barcode: string | null;
  manufacturer_serial: string | null;
  status: SerialStatus;
  created_at: string;
  product_lots: { lot_number: string } | null;
  warehouses: { name: string } | null;
  warehouse_locations: { full_path: string | null; name: string } | null;
}

export type SerialFilter = SerialStatus | 'all';

interface Props {
  productId: string;
  productName: string;
  productBarcode: string;
  status: SerialFilter;
  onStatusChange: (status: SerialFilter) => void;
  pageSize?: number;
  /** 이미 바코드가 있는 시리얼에는 일괄 부여를 막는다 */
  keepExistingBarcodes?: boolean;
  /** 시리얼이 바뀐 뒤 (건수를 다시 세어야 할 때) */
  onChanged?: () => void;
}

type BatchDialog = 'maker' | 'barcode' | 'move';

const placeOf = (s: Serial) => s.warehouse_locations?.full_path ?? s.warehouse_locations?.name ?? s.warehouses?.name ?? null;

/** 제품 하나의 시리얼 목록. 제품 상세와 시리얼 관리가 같이 쓴다. */
export default function SerialTable({
  productId, productName, productBarcode, status, onStatusChange, pageSize = 20, keepExistingBarcodes = false, onChanged,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [serials, setSerials] = useState<Serial[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [batchDialog, setBatchDialog] = useState<BatchDialog | null>(null);
  const [editingBarcode, setEditingBarcode] = useState<Serial | null>(null);
  const [editingMaker, setEditingMaker] = useState<Serial | null>(null);

  // 보는 범위가 바뀌면 첫 쪽부터, 고른 것은 비우고 다시 시작한다
  const [shownStatus, setShownStatus] = useState(status);
  if (shownStatus !== status) {
    setShownStatus(status);
    setPage(1);
    setRowSelection({});
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput === search) return;
      setSearch(searchInput);
      setPage(1);
      setRowSelection({});
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, search]);

  const fetchSerials = useCallback(() => {
    startTransition(async () => {
      try {
        const result = await getProductSerials(productId, { status, page, pageSize, search });
        setSerials(result.serials as unknown as Serial[]);
        setTotal(result.total);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : '시리얼 조회 실패');
      }
    });
  }, [productId, status, page, pageSize, search]);

  useEffect(() => { fetchSerials(); }, [fetchSerials]);

  // 번호가 작은 것부터 — 일괄 부여가 이 순서를 따른다
  const selected = serials.filter((s) => rowSelection[s.id]).sort((a, b) => a.serial_number - b.serial_number);
  const selectedIds = selected.map((s) => s.id);
  const barcodeBlocked = keepExistingBarcodes && selected.some((s) => s.unit_barcode);

  function refresh() {
    fetchSerials();
    onChanged?.();
  }

  function finishBatch() {
    setRowSelection({});
    setBatchDialog(null);
    refresh();
  }

  function handleStatusChange(serialId: string, next: string) {
    startTransition(async () => {
      const result = await updateSerialStatus(serialId, next);
      if (result.error) toast.error(result.error);
      else refresh();
    });
  }

  function handleBatchStatusChange(next: string) {
    if (selectedIds.length === 0) return;
    startTransition(async () => {
      const result = await updateSerialsStatusBatch(selectedIds, next);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(`${selectedIds.length}건 상태 변경 완료`);
        finishBatch();
      }
    });
  }

  function changePage(next: number) {
    setPage(next);
    setRowSelection({});
  }

  function renderStatusSelect(s: Serial) {
    return (
      <Select value={s.status} onValueChange={(v) => handleStatusChange(s.id, v)} disabled={isPending}>
        <SelectTrigger aria-label={`${s.serial_number}번 상태 변경`} className="!h-11 w-24 text-[13px] md:!h-8"><SelectValue placeholder={SERIAL_STATUS_LABEL[s.status]} /></SelectTrigger>
        <SelectContent>
          {SERIAL_STATUSES.map((key) => <SelectItem key={key} value={key}>{SERIAL_STATUS_LABEL[key]}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  }

  function renderCode(value: string | null, emptyText: string, label: string, onClick: () => void) {
    return (
      <button type="button" aria-label={`${label} 보기`} onClick={onClick} className="min-h-11 text-left tabular-nums hover:underline md:min-h-8">
        {value ? <span className="text-blue-700">{value}</span> : <span className="text-gray-500">{emptyText}</span>}
      </button>
    );
  }

  const columns: ColumnDef<Serial, unknown>[] = [
    selectColumn<Serial>(),
    {
      accessorKey: 'serial_number',
      header: '번호',
      size: 72,
      cell: ({ row }) => <span className="text-gray-600 tabular-nums">{row.original.serial_number}</span>,
    },
    {
      accessorKey: 'manufacturer_serial',
      header: '제조사 시리얼',
      enableSorting: false,
      cell: ({ row }) => renderCode(row.original.manufacturer_serial, '입력하기', '제조사 시리얼', () => setEditingMaker(row.original)),
    },
    {
      accessorKey: 'unit_barcode',
      header: '개별 바코드',
      enableSorting: false,
      cell: ({ row }) => renderCode(row.original.unit_barcode, '입력하기', '개별 바코드', () => setEditingBarcode(row.original)),
    },
    {
      id: 'lot',
      header: 'LOT',
      enableSorting: false,
      cell: ({ row }) => <span className="text-gray-600">{row.original.product_lots?.lot_number ?? '-'}</span>,
    },
    {
      id: 'place',
      header: '위치',
      enableSorting: false,
      cell: ({ row }) => {
        const place = placeOf(row.original);
        return <span className="line-clamp-2 w-40 text-[13px] leading-snug break-keep whitespace-normal text-gray-600" title={place ?? undefined}>{place ?? '-'}</span>;
      },
    },
    {
      accessorKey: 'created_at',
      header: '생성일',
      cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.created_at).format('YYYY.MM.DD')}</span>,
    },
    {
      accessorKey: 'status',
      header: '상태',
      enableSorting: false,
      cell: ({ row }) => <Badge variant={SERIAL_STATUS_VARIANT[row.original.status]}>{SERIAL_STATUS_LABEL[row.original.status]}</Badge>,
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">상태 변경</span>,
      size: 112,
      enableSorting: false,
      cell: ({ row }) => renderStatusSelect(row.original),
    },
  ];

  const batchButton = 'h-11 shrink-0 bg-white sm:h-8';

  return (
    <Panel
      title="시리얼 목록"
      caption={`${total.toLocaleString()}건`}
      flush
      action={
        <div className="flex w-full gap-2 sm:w-auto">
          <SearchInput value={searchInput} onChange={setSearchInput} placeholder="바코드, 시리얼, LOT 검색" className="flex-1 sm:w-60" />
          <Select value={status} onValueChange={(v) => onStatusChange(v as SerialFilter)}>
            <SelectTrigger aria-label="상태로 거르기" className="!h-11 w-28 bg-white sm:!h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">모든 상태</SelectItem>
              {SERIAL_STATUSES.map((key) => <SelectItem key={key} value={key}>{SERIAL_STATUS_LABEL[key]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      }
    >
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-blue-50 px-5 py-2.5">
          <span className="mr-1 w-full text-sm font-medium text-blue-900 sm:w-auto">{selected.length}건 선택</span>
          <Button variant="outline" size="sm" className={batchButton} onClick={() => setBatchDialog('maker')}>시리얼 부여</Button>
          <Button
            variant="outline" size="sm" className={batchButton}
            onClick={() => setBatchDialog('barcode')}
            disabled={barcodeBlocked}
            title={barcodeBlocked ? '바코드가 없는 항목만 선택하세요' : undefined}
          >
            바코드 부여
          </Button>
          <Button variant="outline" size="sm" className={batchButton} onClick={() => printSerialLabels(productName, selected)}>바코드 인쇄</Button>
          <Button variant="outline" size="sm" className={batchButton} onClick={() => setBatchDialog('move')}>위치 변경</Button>
          <Select value="" onValueChange={handleBatchStatusChange} disabled={isPending}>
            <SelectTrigger aria-label="고른 항목 상태 변경" className="!h-11 w-28 bg-white text-[13px] sm:!h-8"><SelectValue placeholder="상태 변경" /></SelectTrigger>
            <SelectContent>
              {SERIAL_STATUSES.map((key) => <SelectItem key={key} value={key}>{SERIAL_STATUS_LABEL[key]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      <DataTable
        columns={columns}
        data={serials}
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
        emptyMessage={isPending ? '불러오는 중...' : search || status !== 'all' ? '조건에 맞는 시리얼이 없습니다' : '등록된 시리얼이 없습니다'}
        renderCard={(s) => (
          <div className="flex gap-3">
            <label className="-mr-3 -ml-3.5 flex h-11 w-11 shrink-0 items-center justify-center">
              <span className="sr-only">{s.serial_number}번 선택</span>
              <Checkbox
                checked={!!rowSelection[s.id]}
                onCheckedChange={(v) => setRowSelection((prev) => {
                  const next = { ...prev };
                  if (v) next[s.id] = true;
                  else delete next[s.id];
                  return next;
                })}
              />
            </label>
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-gray-900 tabular-nums">{s.serial_number}번</span>
                {renderStatusSelect(s)}
              </div>
              <dl className="mt-1 grid grid-cols-[64px_minmax(0,1fr)] items-center text-[13px]">
                <dt className="text-gray-500">시리얼</dt>
                <dd className="min-w-0 truncate">{renderCode(s.manufacturer_serial, '입력하기', '제조사 시리얼', () => setEditingMaker(s))}</dd>
                <dt className="text-gray-500">바코드</dt>
                <dd className="min-w-0 truncate">{renderCode(s.unit_barcode, '입력하기', '개별 바코드', () => setEditingBarcode(s))}</dd>
                <dt className="text-gray-500">위치</dt>
                <dd className="truncate text-gray-700">{placeOf(s) ?? '-'}</dd>
              </dl>
            </div>
          </div>
        )}
      />
      <Pager page={page} totalPages={Math.max(1, Math.ceil(total / pageSize))} onChange={changePage} disabled={isPending} />

      {batchDialog === 'barcode' && (
        <UnitBarcodeAssignDialog selectedIds={selectedIds} defaultBarcode={productBarcode} onClose={() => setBatchDialog(null)} onDone={finishBatch} />
      )}
      {batchDialog === 'maker' && (
        <MakerSerialAssignDialog selectedIds={selectedIds} onClose={() => setBatchDialog(null)} onDone={finishBatch} />
      )}
      {batchDialog === 'move' && (
        <MoveLocationDialog selectedIds={selectedIds} onClose={() => setBatchDialog(null)} onDone={finishBatch} />
      )}

      <UnitBarcodeModal
        open={!!editingBarcode}
        onClose={() => setEditingBarcode(null)}
        serialId={editingBarcode?.id ?? ''}
        currentBarcode={editingBarcode?.unit_barcode ?? null}
        productName={productName}
        onSaved={fetchSerials}
      />
      <UnitBarcodeModal
        open={!!editingMaker}
        onClose={() => setEditingMaker(null)}
        serialId={editingMaker?.id ?? ''}
        currentBarcode={editingMaker?.manufacturer_serial ?? null}
        productName={productName}
        onSaved={fetchSerials}
        title="제조사 시리얼 정보"
        label="시리얼"
        placeholder="비워두면 시리얼 제거"
        onSave={updateManufacturerSerial}
      />
    </Panel>
  );
}
