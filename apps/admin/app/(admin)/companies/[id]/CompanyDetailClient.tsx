'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import Link from 'next/link';
import { type ColumnDef } from '@tanstack/react-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataTable } from '@/components/ui/data-table';
import { Segmented } from '@/components/ui/segmented';
import { Textarea } from '@/components/ui/textarea';
import { upsertCompanyProduct, updateCompanyStatus, updateCompany } from '@/actions/companies';
import { addCrmMemo } from '@/actions/orders';
import CountrySelect from '@/components/CountrySelect';
import ShareToChat from '@/components/ShareToChat';
import RecordThread from '@/components/RecordThread';
import type { Company, CrmLog } from '@/types/database';
import dayjs from 'dayjs';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/money';
import DetailHeader from '@/components/DetailHeader';
import InfoRows from '@/components/InfoRows';
import Panel from '@/components/Panel';
import { ORDER_STATUS_LABEL } from '../../orders/orderStatus';
import { COMPANY_STATUSES, COMPANY_STATUS_LABEL, COMPANY_STATUS_VARIANT, type CompanyStatus } from '../companyStatus';

interface ProductRow {
  product: { id: string; name: string; barcode: string; base_price: number; base_stock: number };
  override: {
    custom_price: number | null;
    visible_stock: number | null;
    stock_ratio: number | null;
    max_visible_stock: number | null;
    is_visible: boolean;
  } | null;
  effectivePrice: number;
  effectiveStock: number;
  isVisible: boolean;
}

type ProductRowWithId = ProductRow & { id: string };

interface Transaction {
  id: string;
  type: 'purchase' | 'sale';
  label: string;
  amount: number | null;
  currency: string;
  status: string;
  date: string;
  itemSummary: string;
}

interface Props {
  company: Company;
  companyProducts: ProductRow[];
  crmLogs: CrmLog[];
  transactions: Transaction[];
}

type StockMode = 'direct' | 'ratio';

interface EditState {
  custom_price: string;
  stock_mode: StockMode;
  visible_stock: string;
  stock_ratio: string;
  max_visible_stock: string;
  is_visible: boolean;
}

function calcPreviewStock(baseStock: number, edit: EditState): number {
  if (edit.stock_mode === 'direct') {
    return edit.visible_stock !== '' ? Number(edit.visible_stock) : baseStock;
  }
  let stock = baseStock;
  if (edit.stock_ratio !== '') stock = Math.floor(baseStock * Number(edit.stock_ratio) / 100);
  if (edit.max_visible_stock !== '') stock = Math.min(stock, Number(edit.max_visible_stock));
  return stock;
}

const CONTACT_FIELDS = [
  { key: 'contact_name', label: '이름', placeholder: '담당자 이름' },
  { key: 'contact_position', label: '직무', placeholder: '직무나 직급' },
  { key: 'contact_phone', label: '연락처', placeholder: '010-0000-0000' },
  { key: 'contact_email', label: '이메일', placeholder: 'email@example.com' },
] as const;

const txStatusLabel: Record<string, string> = {
  ...ORDER_STATUS_LABEL,
  unpaid: '미결제',
  partial: '부분결제',
  paid: '결제완료',
};

function txStatusVariant(status: string): 'success' | 'secondary' | 'warning' | 'default' {
  if (status === 'completed' || status === 'paid') return 'success';
  if (status === 'cancelled') return 'secondary';
  if (status === 'pending' || status === 'unpaid') return 'warning';
  return 'default';
}

export default function CompanyDetailClient({ company, companyProducts, crmLogs, transactions }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState<Record<string, EditState>>({});
  const [memo, setMemo] = useState('');

  // 담당자 편집
  const [editingContact, setEditingContact] = useState(false);
  const [contactForm, setContactForm] = useState({
    contact_name: company.contact_name ?? '',
    contact_position: company.contact_position ?? '',
    contact_phone: company.contact_phone ?? '',
    contact_email: company.contact_email ?? '',
  });

  function startEditContact() {
    setContactForm({
      contact_name: company.contact_name ?? '',
      contact_position: company.contact_position ?? '',
      contact_phone: company.contact_phone ?? '',
      contact_email: company.contact_email ?? '',
    });
    setEditingContact(true);
  }

  function cancelEditContact() {
    setEditingContact(false);
  }

  function saveContact() {
    startTransition(async () => {
      const result = await updateCompany(company.id, {
        contact_name: contactForm.contact_name || null,
        contact_position: contactForm.contact_position || null,
        contact_phone: contactForm.contact_phone || null,
        contact_email: contactForm.contact_email || null,
      });
      if (result.error) toast.error(result.error);
      else {
        toast.success('담당자 정보가 저장되었습니다');
        setEditingContact(false);
        router.refresh();
      }
    });
  }

  function handleStatusChange(status: Company['status']) {
    startTransition(async () => {
      const result = await updateCompanyStatus(company.id, status);
      if (result.error) toast.error(result.error);
      else {
        toast.success(
          status === 'active'
            ? '활성화되었습니다. 안내 이메일을 발송했습니다.'
            : '상태가 변경되었습니다.',
        );
        router.refresh();
      }
    });
  }

  function handleCountryChange(code: string | null) {
    startTransition(async () => {
      const result = await updateCompany(company.id, { country: code });
      if (result.error) toast.error(result.error);
      else router.refresh();
    });
  }

  function handleRoleToggle(field: 'is_supplier' | 'is_customer', value: boolean) {
    startTransition(async () => {
      const result = await updateCompany(company.id, { [field]: value });
      if (result.error) toast.error(result.error);
      else router.refresh();
    });
  }

  function handleAddMemo() {
    if (!memo.trim()) return;
    startTransition(async () => {
      const result = await addCrmMemo(company.id, memo.trim());
      if (result.error) toast.error(result.error);
      else {
        toast.success('메모가 추가되었습니다');
        setMemo('');
        router.refresh();
      }
    });
  }

  function getEdit(productId: string, row: ProductRow): EditState {
    if (editing[productId]) return editing[productId];
    const o = row.override;
    const stock_mode: StockMode = (o?.stock_ratio != null || o?.max_visible_stock != null) ? 'ratio' : 'direct';
    return {
      custom_price: o?.custom_price != null ? String(o.custom_price) : '',
      stock_mode,
      visible_stock: o?.visible_stock != null ? String(o.visible_stock) : '',
      stock_ratio: o?.stock_ratio != null ? String(o.stock_ratio) : '',
      max_visible_stock: o?.max_visible_stock != null ? String(o.max_visible_stock) : '',
      is_visible: row.isVisible,
    };
  }

  function setField<K extends keyof EditState>(productId: string, row: ProductRow, field: K, value: EditState[K]) {
    setEditing((prev) => ({
      ...prev,
      [productId]: { ...getEdit(productId, row), [field]: value },
    }));
  }

  function setMode(productId: string, row: ProductRow, mode: StockMode) {
    setEditing((prev) => ({
      ...prev,
      [productId]: {
        ...getEdit(productId, row),
        stock_mode: mode,
        ...(mode === 'direct' ? { stock_ratio: '', max_visible_stock: '' } : { visible_stock: '' }),
      },
    }));
  }

  function handleSave(productId: string, row: ProductRow) {
    const edit = getEdit(productId, row);

    if (edit.stock_mode === 'ratio' && edit.stock_ratio !== '') {
      const ratio = Number(edit.stock_ratio);
      if (ratio < 1 || ratio > 100) {
        toast.error('노출 비율은 1~100 사이로 입력하세요');
        return;
      }
    }

    startTransition(async () => {
      const result = await upsertCompanyProduct(company.id, productId, {
        custom_price: edit.custom_price !== '' ? Number(edit.custom_price) : null,
        visible_stock: edit.stock_mode === 'direct' && edit.visible_stock !== '' ? Number(edit.visible_stock) : null,
        stock_ratio: edit.stock_mode === 'ratio' && edit.stock_ratio !== '' ? Number(edit.stock_ratio) : null,
        max_visible_stock: edit.stock_mode === 'ratio' && edit.max_visible_stock !== '' ? Number(edit.max_visible_stock) : null,
        is_visible: edit.is_visible,
      });
      if (result.error) toast.error(result.error);
      else { toast.success('저장되었습니다'); router.refresh(); }
    });
  }

  const dataWithId: ProductRowWithId[] = useMemo(
    () => companyProducts.map((row) => ({ ...row, id: row.product.id })),
    [companyProducts],
  );

  function renderStockFields(r: ProductRow) {
    const edit = getEdit(r.product.id, r);
    return (
      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
        <Segmented
          label={`${r.product.name} 재고 노출 방식`}
          value={edit.stock_mode}
          onChange={(mode) => setMode(r.product.id, r, mode)}
          options={[['direct', '개수'], ['ratio', '비율']]}
        />

        {edit.stock_mode === 'direct' && (
          <Input
            type="number" min={0}
            value={edit.visible_stock}
            onChange={(e) => setField(r.product.id, r, 'visible_stock', e.target.value)}
            placeholder="기본재고"
            aria-label="보여줄 재고 개수"
            className="h-11 md:h-9 w-24 text-right"
          />
        )}

        {edit.stock_mode === 'ratio' && (
          <div className="flex items-center gap-1">
            <Input
              type="number" min={1} max={100}
              value={edit.stock_ratio}
              onChange={(e) => setField(r.product.id, r, 'stock_ratio', e.target.value)}
              placeholder="100"
              aria-label="보여줄 재고 비율"
              className="h-11 md:h-9 w-16 text-right"
            />
            <span className="shrink-0 text-[13px] text-gray-500">%, 최대</span>
            <Input
              type="number" min={0}
              value={edit.max_visible_stock}
              onChange={(e) => setField(r.product.id, r, 'max_visible_stock', e.target.value)}
              placeholder="없음"
              aria-label="보여줄 재고 최대 개수"
              className="h-11 md:h-9 w-20 text-right"
            />
          </div>
        )}
      </div>
    );
  }

  // 좁은 화면에서 표 대신 쓰는 제품 하나
  function renderProductCard(r: ProductRowWithId) {
    const edit = getEdit(r.product.id, r);
    return (
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900">{r.product.name}</p>
            <p className="text-[13px] text-gray-500">기본 {formatMoney(r.product.base_price)}, 재고 {r.product.base_stock}개</p>
          </div>
          <label className="-my-2 flex min-h-11 shrink-0 items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={edit.is_visible}
              onChange={(e) => setField(r.product.id, r, 'is_visible', e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            노출
          </label>
        </div>
        <label className="flex items-center justify-between gap-3 text-[13px] text-gray-500">
          이 거래처 단가
          <Input
            type="number" min={0}
            value={edit.custom_price}
            onChange={(e) => setField(r.product.id, r, 'custom_price', e.target.value)}
            placeholder="기본단가"
            className="h-11 w-32 text-right text-gray-900"
          />
        </label>
        {renderStockFields(r)}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-gray-500">거래처에는 재고 {calcPreviewStock(r.product.base_stock, edit)}개로 보입니다</span>
          <Button variant={editing[r.product.id] ? 'default' : 'outline'} className="h-11" onClick={() => handleSave(r.product.id, r)} disabled={isPending}>저장</Button>
        </div>
      </div>
    );
  }

  const columns: ColumnDef<ProductRowWithId, unknown>[] = useMemo(() => [
    {
      id: 'name',
      header: '제품명',
      enableSorting: false,
      cell: ({ row }) => {
        const r = row.original;
        return (
          <div>
            <p className="font-medium text-gray-900">{r.product.name}</p>
            <p className="text-[13px] text-gray-500">{r.product.barcode}, 재고 {r.product.base_stock}개</p>
          </div>
        );
      },
    },
    {
      id: 'base_price',
      header: () => <span className="w-full text-right block">기본단가</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="text-right text-gray-600 tabular-nums">
          {formatMoney(row.original.product.base_price)}
        </div>
      ),
    },
    {
      id: 'custom_price',
      header: () => <span className="w-full text-right block">이 거래처 단가</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const r = row.original;
        const edit = getEdit(r.product.id, r);
        return (
          <div className="text-right">
            <Input
              type="number" min={0}
              value={edit.custom_price}
              onChange={(e) => setField(r.product.id, r, 'custom_price', e.target.value)}
              placeholder="기본단가"
              aria-label={`${r.product.name} 단가`}
              className="ml-auto h-9 w-28 text-right"
            />
          </div>
        );
      },
    },
    {
      id: 'stock_settings',
      header: '재고 노출 설정',
      size: 288,
      enableSorting: false,
      cell: ({ row }) => renderStockFields(row.original),
    },
    {
      id: 'effective_stock',
      header: () => <span className="w-full text-right block">보이는 재고</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const r = row.original;
        const edit = getEdit(r.product.id, r);
        const preview = calcPreviewStock(r.product.base_stock, edit);
        const isChanged = preview !== r.product.base_stock;
        return (
          <div className="text-right">
            <span className={`font-semibold tabular-nums ${isChanged ? 'text-blue-700' : 'text-gray-500'}`}>
              {preview}
            </span>
          </div>
        );
      },
    },
    {
      id: 'is_visible',
      header: () => <span className="w-full text-center block">노출</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const r = row.original;
        const edit = getEdit(r.product.id, r);
        return (
          <div className="text-center">
            <input
              type="checkbox"
              checked={edit.is_visible}
              onChange={(e) => setField(r.product.id, r, 'is_visible', e.target.checked)}
              aria-label={`${r.product.name} 노출`}
              className="h-4 w-4 accent-primary"
            />
          </div>
        );
      },
    },
    {
      id: 'save',
      header: () => <span className="sr-only">저장</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const r = row.original;
        return (
          <div className="text-right">
            <Button
              size="sm" variant={editing[r.product.id] ? 'default' : 'outline'}
              onClick={() => handleSave(r.product.id, r)}
              disabled={isPending}
              className="h-9"
            >
              저장
            </Button>
          </div>
        );
      },
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [isPending, editing]);

  const roles = [
    { field: 'is_customer', label: '고객사', checked: company.is_customer },
    { field: 'is_supplier', label: '공급처', checked: company.is_supplier },
  ] as const;

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref="/companies"
        backLabel="거래처 관리"
        title={company.name}
        badges={<Badge variant={COMPANY_STATUS_VARIANT[company.status]}>{COMPANY_STATUS_LABEL[company.status]}</Badge>}
        meta={`${dayjs(company.created_at).format('YYYY.MM.DD')} 등록`}
      >
        <ShareToChat entityType="company" entityId={company.id} label={company.name} />
        <Select
          value={company.status}
          onValueChange={(v) => handleStatusChange(v as CompanyStatus)}
          disabled={isPending}
        >
          <SelectTrigger aria-label="거래처 상태 변경" className="!h-11 w-28 sm:!h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            {COMPANY_STATUSES.map((s) => <SelectItem key={s} value={s}>{COMPANY_STATUS_LABEL[s]}</SelectItem>)}
          </SelectContent>
        </Select>
      </DetailHeader>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-5">
          <Panel title="거래 이력" caption={transactions.length > 0 ? `${transactions.length}건` : undefined}>
            {transactions.length === 0 ? (
              <p className="text-sm text-gray-500">아직 거래한 기록이 없습니다</p>
            ) : (
              <ul className="-my-1 max-h-[26rem] divide-y divide-gray-100 overflow-y-auto">
                {transactions.map((tx) => (
                  <li key={`${tx.type}-${tx.id}`}>
                    <Link
                      href={tx.type === 'purchase' ? `/receiving/${tx.id}` : `/orders/${tx.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg py-3 transition-colors hover:bg-[#f5f7fb]"
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-gray-900">{tx.label}</span>
                          <Badge variant={txStatusVariant(tx.status)}>{txStatusLabel[tx.status] ?? tx.status}</Badge>
                        </span>
                        <span className="mt-0.5 block truncate text-[13px] text-gray-500">
                          {[tx.type === 'purchase' ? '구매' : '판매', dayjs(tx.date).format('YYYY.MM.DD'), tx.itemSummary].filter(Boolean).join(', ')}
                        </span>
                      </span>
                      {tx.amount != null && (
                        <span className="flex-shrink-0 text-sm font-semibold text-gray-900 tabular-nums">{formatMoney(tx.amount, tx.currency)}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="메모와 이력">
            <Textarea
              aria-label="거래처 메모"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="이 거래처에 대해 남길 메모"
              className="min-h-[64px] resize-none text-sm"
            />
            {memo.trim() && (
              <Button className="mt-2 h-11 w-full sm:h-9" onClick={handleAddMemo} disabled={isPending}>메모 남기기</Button>
            )}
            {crmLogs.length === 0 ? (
              <p className="mt-3 text-sm text-gray-500">아직 남은 이력이 없습니다</p>
            ) : (
              <ul className="mt-3 max-h-80 divide-y divide-gray-100 overflow-y-auto">
                {crmLogs.map((log) => (
                  <li key={log.id} className="py-2.5 text-sm">
                    <p className="flex items-baseline justify-between gap-3">
                      <span className={cn('font-medium', log.action === '발주 취소' ? 'text-red-700' : 'text-gray-900')}>{log.action}</span>
                      <span className="flex-shrink-0 text-[13px] text-gray-500 tabular-nums">{dayjs(log.created_at).format('YYYY.MM.DD HH:mm')}</span>
                    </p>
                    {log.memo && <p className="mt-0.5 break-words whitespace-pre-wrap text-gray-700">{log.memo}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-5">
          <Panel
            title="담당자"
            action={editingContact ? (
              <span className="flex gap-1">
                <Button variant="ghost" size="sm" className="h-11 sm:h-8" onClick={cancelEditContact} disabled={isPending}>취소</Button>
                <Button size="sm" className="h-11 sm:h-8" onClick={saveContact} disabled={isPending}>저장</Button>
              </span>
            ) : (
              <Button variant="ghost" size="sm" className="-my-1 h-11 text-gray-600 sm:h-8" onClick={startEditContact}>수정</Button>
            )}
          >
            {editingContact ? (
              <div className="space-y-3">
                {CONTACT_FIELDS.map((field) => (
                  <label key={field.key} className="block text-[13px] text-gray-500">
                    {field.label}
                    <Input
                      value={contactForm[field.key]}
                      onChange={(e) => setContactForm({ ...contactForm, [field.key]: e.target.value })}
                      placeholder={field.placeholder}
                      className="mt-1 h-11 text-gray-900 sm:h-9"
                    />
                  </label>
                ))}
              </div>
            ) : (
              <InfoRows rows={CONTACT_FIELDS.map((field) => ({ label: field.label, value: company[field.key] }))} />
            )}
          </Panel>

          <Panel title="거래처 정보">
            <InfoRows
              rows={[
                {
                  label: '구분',
                  value: (
                    <span className="flex gap-4">
                      {roles.map((role) => (
                        <label key={role.field} className="-my-3 flex min-h-11 cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={role.checked}
                            onChange={(e) => handleRoleToggle(role.field, e.target.checked)}
                            disabled={isPending}
                            className="accent-primary"
                          />
                          {role.label}
                        </label>
                      ))}
                    </span>
                  ),
                },
                { label: '국가', value: <CountrySelect value={company.country} onChange={handleCountryChange} disabled={isPending} /> },
              ]}
            />
          </Panel>
        </div>
      </div>

      {/* 단가·재고·노출 — 고객사일 때만 표시 */}
      {company.is_customer && (
        <Panel title="제품별 단가와 노출" flush>
          <p className="-mt-2 px-5 pb-3 text-[13px] break-keep text-gray-500">단가를 비워두면 기본단가가 적용됩니다. 바꾼 제품은 저장을 눌러야 반영됩니다.</p>
          <DataTable columns={columns} data={dataWithId} emptyMessage="등록된 제품이 없습니다" renderCard={renderProductCard} />
        </Panel>
      )}

      {/* 레코드 스레드 — 이 거래처에 붙는 대화 + 역링크 */}
      <Panel>
        <RecordThread entityType="company" entityId={company.id} entityLabel={company.name} />
      </Panel>
    </div>
  );
}
