'use client';

import {
  type ColumnDef,
  type CellContext,
  type HeaderContext,
  type SortingState,
  type RowSelectionState,
  type ColumnFiltersState,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useState } from 'react';
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface DataTableProps<TData extends { id: string }> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  /** Record<row.id, boolean> 형태의 선택 상태 */
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: (selection: RowSelectionState) => void;
  emptyMessage?: string;
  onRowClick?: (row: TData) => void;
  /** 글로벌 필터 값 (모든 컬럼 대상 검색) */
  globalFilter?: string;
  /** 좁은 화면에서 표 대신 보여줄 한 줄. 없으면 표가 가로로 밀린다 */
  renderCard?: (row: TData) => React.ReactNode;
}

/** 체크박스 선택 컬럼 헬퍼 */
// 표는 cell 함수가 바뀌면 칸을 새로 만든다. 밖에 고정해 둬야 체크해도 키보드 위치가 풀리지 않는다
function SelectAllCell<TData>({ table }: HeaderContext<TData, unknown>) {
  return (
    <Checkbox
      aria-label="이 쪽 모두 선택"
      checked={table.getIsAllPageRowsSelected()}
      onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
    />
  );
}

function SelectRowCell<TData>({ row }: CellContext<TData, unknown>) {
  return (
    <Checkbox
      aria-label={`${row.index + 1}번째 줄 선택`}
      // 줄을 누르면 상세로 가는 표에서, 체크만 하려다 화면이 넘어가지 않게 한다
      onClick={(e) => e.stopPropagation()}
      checked={row.getIsSelected()}
      onCheckedChange={(v) => row.toggleSelected(!!v)}
    />
  );
}

export function selectColumn<TData extends { id: string }>(): ColumnDef<TData, unknown> {
  return { id: 'select', size: 40, enableSorting: false, header: SelectAllCell, cell: SelectRowCell };
}

export function DataTable<TData extends { id: string }>({
  columns,
  data,
  rowSelection,
  onRowSelectionChange,
  emptyMessage = '데이터가 없습니다',
  onRowClick,
  globalFilter,
  renderCard,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);

  const table = useReactTable({
    data,
    columns,
    getRowId: (row) => row.id,
    state: {
      sorting,
      rowSelection: rowSelection ?? {},
      globalFilter,
    },
    onSortingChange: setSorting,
    onRowSelectionChange: onRowSelectionChange
      ? (updater) => {
          const next = typeof updater === 'function'
            ? updater(rowSelection ?? {})
            : updater;
          onRowSelectionChange(next);
        }
      : undefined,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    enableRowSelection: !!onRowSelectionChange,
  });

  const tableView = (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((hg) => (
          <TableRow key={hg.id} className="border-gray-100 bg-[#f7f9fc] hover:bg-[#f7f9fc]">
            {hg.headers.map((header) => {
              const sortable = header.column.getCanSort();
              const sorted = header.column.getIsSorted();
              return (
                <TableHead
                  key={header.id}
                  className={cn('group/head first:pl-5 last:pr-5', sortable && 'cursor-pointer select-none')}
                  style={header.getSize() !== 150 ? { width: header.getSize() } : undefined}
                  onClick={sortable ? header.column.getToggleSortingHandler() : undefined}
                >
                  {header.isPlaceholder ? null : (
                    // 화살표는 칸 사이 여백에 걸쳐서, 오른쪽 정렬한 제목이 숫자와 줄이 맞게 한다
                    <div className="flex items-center gap-1">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {sortable && (
                        sorted === 'asc' ? <ArrowUp size={14} className="-mr-[18px] shrink-0 text-gray-600" />
                        : sorted === 'desc' ? <ArrowDown size={14} className="-mr-[18px] shrink-0 text-gray-600" />
                        : <ArrowUpDown size={14} className="-mr-[18px] shrink-0 text-gray-400 opacity-0 transition-opacity group-hover/head:opacity-100" />
                      )}
                    </div>
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columns.length} className="py-12 text-center text-sm text-gray-500">
              {emptyMessage}
            </TableCell>
          </TableRow>
        ) : (
          table.getRowModel().rows.map((row) => (
            <TableRow
              key={row.id}
              data-state={row.getIsSelected() ? 'selected' : undefined}
              className={cn(
                'border-gray-100 hover:bg-[#f5f7fb]',
                row.getIsSelected() && 'bg-blue-50/50',
                onRowClick && 'cursor-pointer',
              )}
              onClick={onRowClick ? () => onRowClick(row.original) : undefined}
            >
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} className="first:pl-5 last:pr-5">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );

  if (!renderCard) return tableView;

  const rows = table.getRowModel().rows;
  return (
    <>
      <div className="hidden md:block">{tableView}</div>
      {rows.length === 0 ? (
        <p className="px-5 py-12 text-center text-sm text-gray-500 md:hidden">{emptyMessage}</p>
      ) : (
        <ul className="divide-y divide-gray-100 md:hidden">
          {rows.map((row) => (
            <li
              key={row.id}
              className={cn('px-5 py-3.5', onRowClick && 'cursor-pointer active:bg-[#f5f7fb]')}
              onClick={onRowClick ? () => onRowClick(row.original) : undefined}
            >
              {renderCard(row.original)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
