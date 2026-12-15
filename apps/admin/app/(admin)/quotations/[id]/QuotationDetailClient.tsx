'use client';

import { useState, useTransition, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import Link from 'next/link';
import { type ColumnDef } from '@tanstack/react-table';
import { Download, Plus, Trash2, Send } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataTable } from '@/components/ui/data-table';
import { updateQuotationStatus, updateQuotationItems, sendQuotationEmail } from '@/actions/quotations';
import RecordThread from '@/components/RecordThread';
import ShareToChat from '@/components/ShareToChat';
import dayjs from 'dayjs';
import { confirmDialog } from '@/lib/confirmDialog';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import AmountRows from '@/components/AmountRows';
import DetailHeader from '@/components/DetailHeader';
import HeroPanel from '@/components/HeroPanel';
import InfoRows from '@/components/InfoRows';
import Panel from '@/components/Panel';
import StepTrack from '@/components/StepTrack';
import UnsavedBar from '@/components/UnsavedBar';
import { QUOTATION_STATUSES, QUOTATION_STATUS_LABEL, QUOTATION_STATUS_VARIANT, type QuotationStatus } from '../quotationStatus';

interface QuotationItem {
  id: string;
  product_id: string | null;
  label: string | null;
  quantity: number;
  unit_price: number;
  is_taxable: boolean;
  products: { name: string; barcode: string } | null;
}

interface OrderRef { id: string; order_number: string | null; status: string; }

interface Quotation {
  id: string;
  number: string;
  status: QuotationStatus;
  issued_at: string;
  issued_by: string | null;
  order_id: string | null;
  company_id: string;
  companies: { id: string; name: string } | null;
  quotation_items: QuotationItem[];
  orders: OrderRef | null;
}

interface ProductRef {
  id: string;
  name: string;
  barcode: string;
  base_price: number;
}

interface Props {
  quotation: Quotation;
  products: ProductRef[];
}

// 항목 종류: product(제품), custom(기타비용), discount(할인)
type ItemType = 'product' | 'custom' | 'discount';

type DiscountMode = 'amount' | 'percent';

interface EditItem {
  key: string;
  type: ItemType;
  product_id: string | null;
  label: string;
  quantity: string;
  unit_price: string;
  is_taxable: boolean;
  discount_mode: DiscountMode;
}

// DataTable requires { id: string }
type EditItemRow = EditItem & { id: string };

let keyCounter = 0;
function nextKey() { return `item-${++keyCounter}`; }

function classifyItem(item: QuotationItem): ItemType {
  if (item.product_id) return 'product';
  if (item.unit_price < 0) return 'discount';
  return 'custom';
}

function toRow(item: EditItem): EditItemRow {
  return { ...item, id: item.key };
}

export default function QuotationDetailClient({ quotation, products }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const orderLocked = quotation.orders != null && quotation.orders.status !== 'pending';
  const editable = quotation.status !== 'confirmed' && !orderLocked;

  const [items, setItems] = useState<EditItem[]>(
    quotation.quotation_items.map((item) => ({
      key: nextKey(),
      type: classifyItem(item),
      product_id: item.product_id,
      label: item.label ?? item.products?.name ?? '',
      quantity: String(item.quantity),
      unit_price: String(item.unit_price),
      is_taxable: item.is_taxable,
      discount_mode: 'amount',
    })),
  );

  const [dirty, setDirty] = useState(false);

  function toggleDiscountMode(key: string) {
    setItems((prev) => {
      // 할인 기준: 제품+기타 소계
      const baseTotal = prev
        .filter((i) => i.type === 'product' || i.type === 'custom')
        .reduce((s, i) => s + (parseInt(i.quantity, 10) || 0) * (parseFloat(i.unit_price) || 0), 0);
      return prev.map((item) => {
        if (item.key !== key) return item;
        const newMode: DiscountMode = item.discount_mode === 'amount' ? 'percent' : 'amount';
        if (newMode === 'percent') {
          const currentAmount = Math.abs(parseFloat(item.unit_price) || 0);
          const pct = baseTotal > 0 ? Math.round((currentAmount / baseTotal) * 100) : 0;
          return { ...item, discount_mode: newMode, unit_price: String(pct), quantity: '1' };
        } else {
          const pct = parseFloat(item.unit_price) || 0;
          const amount = Math.round(baseTotal * pct / 100);
          return { ...item, discount_mode: newMode, unit_price: String(amount), quantity: '1' };
        }
      });
    });
    setDirty(true);
  }

  function updateItem(key: string, field: keyof Omit<EditItem, 'key' | 'type'>, value: string | boolean) {
    setItems((prev) => prev.map((item) =>
      item.key === key ? { ...item, [field]: value } : item,
    ));
    setDirty(true);
  }

  function handleProductChange(key: string, productId: string) {
    const product = products.find((p) => p.id === productId);
    setItems((prev) => prev.map((item) =>
      item.key === key
        ? { ...item, product_id: productId, label: product?.name ?? '', unit_price: String(product?.base_price ?? 0) }
        : item,
    ));
    setDirty(true);
  }

  function addProductItem() {
    setItems((prev) => [...prev, { key: nextKey(), type: 'product', product_id: null, label: '', quantity: '1', unit_price: '0', is_taxable: true, discount_mode: 'amount' }]);
    setDirty(true);
  }

  function addCustomItem() {
    setItems((prev) => [...prev, { key: nextKey(), type: 'custom', product_id: null, label: '', quantity: '1', unit_price: '0', is_taxable: true, discount_mode: 'amount' }]);
    setDirty(true);
  }

  function addDiscountItem() {
    setItems((prev) => [...prev, { key: nextKey(), type: 'discount', product_id: null, label: '', quantity: '1', unit_price: '0', is_taxable: false, discount_mode: 'amount' }]);
    setDirty(true);
  }

  function removeItem(key: string) {
    setItems((prev) => prev.filter((item) => item.key !== key));
    setDirty(true);
  }

  function handleStatusChange(status: QuotationStatus) {
    startTransition(async () => {
      const result = await updateQuotationStatus(quotation.id, status);
      if (result.error) toast.error(result.error);
      else { toast.success('상태가 변경되었습니다'); router.refresh(); }
    });
  }

  // 항목 파싱 + 검증 → 저장. 성공 시 true, 실패 시 false
  async function saveItems(): Promise<boolean> {
    const parsed = items.map((item) => {
      const qty = parseInt(item.quantity, 10) || 0;
      const price = parseFloat(item.unit_price) || 0;
      let finalPrice = price;
      let finalQty = qty;
      if (item.type === 'discount') {
        if (item.discount_mode === 'percent') {
          // 퍼센트 → 금액으로 변환해서 저장
          finalPrice = -Math.round(preDiscountTotal * price / 100);
          finalQty = 1;
        } else {
          finalPrice = -Math.abs(price);
        }
      }
      return {
        product_id: item.type === 'product' ? item.product_id : null,
        label: item.type !== 'product' ? item.label : null,
        quantity: finalQty,
        unit_price: item.type === 'discount' ? finalPrice : price,
        is_taxable: item.is_taxable,
      };
    });

    // 제품 항목 검증
    const pItems = parsed.filter((_, i) => items[i].type === 'product');
    if (pItems.some((i) => !i.product_id)) {
      toast.error('제품을 선택하세요');
      return false;
    }

    // 커스텀/할인 항목 검증
    const cItems = parsed.filter((_, i) => items[i].type !== 'product');
    if (cItems.some((i) => !i.label?.trim())) {
      toast.error('항목명을 입력하세요');
      return false;
    }

    if (parsed.some((i) => i.quantity < 1)) {
      toast.error('수량은 1 이상이어야 합니다');
      return false;
    }

    const result = await updateQuotationItems(quotation.id, parsed);
    if (result.error) {
      toast.error(result.error);
      return false;
    }
    setDirty(false);
    return true;
  }

  function handleSave() {
    startTransition(async () => {
      const ok = await saveItems();
      if (ok) {
        toast.success('견적서가 수정되었습니다');
        router.refresh();
      }
    });
  }

  async function handleSend() {
    if (!await confirmDialog('선택하신 내용으로 견적서를 발송하시겠습니까?')) return;
    startTransition(async () => {
      if (dirty) {
        const ok = await saveItems();
        if (!ok) return;
      }
      const result = await sendQuotationEmail(quotation.id);
      if (result.error) toast.error(result.error);
      else {
        toast.success(`견적서 ${result.number} 이메일 발송 완료`);
        router.refresh();
      }
    });
  }

  function handleDownload() {
    startTransition(async () => {
      if (dirty) {
        const ok = await saveItems();
        if (!ok) return;
      }
      const res = await fetch(`/api/quotations/${quotation.id}/pdf`);
      if (!res.ok) { toast.error('PDF 생성 실패'); return; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `견적서_${quotation.number}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // 금액 계산
  const productSubtotal = items
    .filter((i) => i.type === 'product')
    .reduce((s, i) => s + (parseInt(i.quantity, 10) || 0) * (parseFloat(i.unit_price) || 0), 0);
  const customSubtotal = items
    .filter((i) => i.type === 'custom')
    .reduce((s, i) => s + (parseInt(i.quantity, 10) || 0) * (parseFloat(i.unit_price) || 0), 0);
  const preDiscountTotal = productSubtotal + customSubtotal;
  const discountTotal = items
    .filter((i) => i.type === 'discount')
    .reduce((s, i) => {
      if (i.discount_mode === 'percent') {
        const pct = parseFloat(i.unit_price) || 0;
        return s + Math.round(preDiscountTotal * pct / 100);
      }
      return s + (parseInt(i.quantity, 10) || 0) * Math.abs(parseFloat(i.unit_price) || 0);
    }, 0);
  const subtotal = productSubtotal + customSubtotal - discountTotal;
  const taxableTotal = items
    .filter((i) => i.is_taxable)
    .reduce((s, i) => {
      const qty = parseInt(i.quantity, 10) || 0;
      const price = parseFloat(i.unit_price) || 0;
      if (i.type === 'discount') {
        if (i.discount_mode === 'percent') return s - Math.round(preDiscountTotal * price / 100);
        return s - qty * Math.abs(price);
      }
      return s + qty * price;
    }, 0);
  const tax = Math.floor(taxableTotal * 0.1);

  const productItems = items.filter((i) => i.type === 'product');
  const customItems = items.filter((i) => i.type === 'custom');
  const discountItems = items.filter((i) => i.type === 'discount');

  // 카드별 과세액
  const productTaxable = productItems
    .filter((i) => i.is_taxable)
    .reduce((s, i) => s + (parseInt(i.quantity, 10) || 0) * (parseFloat(i.unit_price) || 0), 0);
  const productTax = Math.floor(productTaxable * 0.1);

  const customTaxable = customItems
    .filter((i) => i.is_taxable)
    .reduce((s, i) => s + (parseInt(i.quantity, 10) || 0) * (parseFloat(i.unit_price) || 0), 0);
  const customTax = Math.floor(customTaxable * 0.1);

  const discountTaxable = discountItems
    .filter((i) => i.is_taxable)
    .reduce((s, i) => {
      if (i.discount_mode === 'percent') {
        const pct = parseFloat(i.unit_price) || 0;
        return s + Math.round(preDiscountTotal * pct / 100);
      }
      return s + (parseInt(i.quantity, 10) || 0) * Math.abs(parseFloat(i.unit_price) || 0);
    }, 0);
  const discountTax = Math.floor(discountTaxable * 0.1);

  // DataTable 용 행 데이터 (id 필드 추가)
  const productRows = useMemo(() => productItems.map(toRow), [productItems]);
  const customRows = useMemo(() => customItems.map(toRow), [customItems]);
  const discountRows = useMemo(() => discountItems.map(toRow), [discountItems]);

  // 제품 항목 컬럼
  const productColumns = useMemo<ColumnDef<EditItemRow, unknown>[]>(() => {
    const cols: ColumnDef<EditItemRow, unknown>[] = [
      {
        id: 'product',
        header: '제품',
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          if (editable) {
            return (
              <Select value={item.product_id ?? ''} onValueChange={(v) => handleProductChange(item.key, v)}>
                <SelectTrigger className="h-8 text-sm w-full">
                  <SelectValue placeholder="제품 선택" />
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          }
          return <span className="text-sm">{item.label || '-'}</span>;
        },
      },
      {
        id: 'quantity',
        header: () => <div className="w-full text-right">수량</div>,
        size: 96,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          if (editable) {
            return (
              <Input type="number" min={1} value={item.quantity} onChange={(e) => updateItem(item.key, 'quantity', e.target.value)} className="h-8 text-right text-sm w-full" />
            );
          }
          return <div className="text-right text-sm">{item.quantity}</div>;
        },
      },
      {
        id: 'unit_price',
        header: () => <div className="w-full text-right">단가</div>,
        size: 128,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const price = parseFloat(item.unit_price) || 0;
          if (editable) {
            return (
              <Input type="number" min={0} value={item.unit_price} onChange={(e) => updateItem(item.key, 'unit_price', e.target.value)} className="h-8 text-right text-sm w-full" />
            );
          }
          return <div className="text-right text-sm">{formatMoney(price)}</div>;
        },
      },
      {
        id: 'amount',
        header: () => <div className="w-full text-right">금액</div>,
        size: 128,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const qty = parseInt(item.quantity, 10) || 0;
          const price = parseFloat(item.unit_price) || 0;
          return <div className="text-right text-sm font-medium">{formatMoney((qty * price))}</div>;
        },
      },
      {
        id: 'tax',
        header: () => <div className="w-full text-right">부가세</div>,
        size: 96,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const qty = parseInt(item.quantity, 10) || 0;
          const price = parseFloat(item.unit_price) || 0;
          return (
            <div className="text-right">
              <button
                type="button"
                onClick={() => { if (editable) updateItem(item.key, 'is_taxable', !item.is_taxable); }}
                className={`text-sm ${editable ? 'underline decoration-gray-300 underline-offset-4 hover:text-blue-700' : ''} ${item.is_taxable ? 'text-gray-700' : 'text-gray-400'}`}
                disabled={!editable}
                title={editable ? '누르면 과세·비과세가 바뀝니다' : undefined}
              >
                {item.is_taxable ? formatMoney(Math.floor(qty * price * 0.1)) : '비과세'}
              </button>
            </div>
          );
        },
      },
    ];
    if (editable) {
      cols.push({
        id: 'delete',
        header: '',
        size: 48,
        enableSorting: false,
        cell: ({ row }) => (
          <Button variant="ghost" size="sm" aria-label="항목 삭제" className="h-8 w-8 p-0 text-gray-500 hover:bg-red-50 hover:text-red-700" onClick={() => removeItem(row.original.key)}>
            <Trash2 size={14} />
          </Button>
        ),
      });
    }
    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, products]);

  // 기타 비용 컬럼
  const customColumns = useMemo<ColumnDef<EditItemRow, unknown>[]>(() => {
    const cols: ColumnDef<EditItemRow, unknown>[] = [
      {
        id: 'label',
        header: '항목명',
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          if (editable) {
            return (
              <Input placeholder="예: 수리비, 출장비, 포장비" value={item.label} onChange={(e) => updateItem(item.key, 'label', e.target.value)} className="h-8 text-sm" />
            );
          }
          return <span className="text-sm">{item.label}</span>;
        },
      },
      {
        id: 'quantity',
        header: () => <div className="w-full text-right">수량</div>,
        size: 96,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          if (editable) {
            return (
              <Input type="number" min={1} value={item.quantity} onChange={(e) => updateItem(item.key, 'quantity', e.target.value)} className="h-8 text-right text-sm w-full" />
            );
          }
          return <div className="text-right text-sm">{item.quantity}</div>;
        },
      },
      {
        id: 'unit_price',
        header: () => <div className="w-full text-right">금액</div>,
        size: 128,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const price = parseFloat(item.unit_price) || 0;
          if (editable) {
            return (
              <Input type="number" min={0} value={item.unit_price} onChange={(e) => updateItem(item.key, 'unit_price', e.target.value)} className="h-8 text-right text-sm w-full" />
            );
          }
          return <div className="text-right text-sm">{formatMoney(price)}</div>;
        },
      },
      {
        id: 'subtotal',
        header: () => <div className="w-full text-right">소계</div>,
        size: 128,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const qty = parseInt(item.quantity, 10) || 0;
          const price = parseFloat(item.unit_price) || 0;
          return <div className="text-right text-sm font-medium">{formatMoney((qty * price))}</div>;
        },
      },
      {
        id: 'tax',
        header: () => <div className="w-full text-right">부가세</div>,
        size: 96,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const qty = parseInt(item.quantity, 10) || 0;
          const price = parseFloat(item.unit_price) || 0;
          return (
            <div className="text-right">
              <button
                type="button"
                onClick={() => { if (editable) updateItem(item.key, 'is_taxable', !item.is_taxable); }}
                className={`text-sm ${editable ? 'underline decoration-gray-300 underline-offset-4 hover:text-blue-700' : ''} ${item.is_taxable ? 'text-gray-700' : 'text-gray-400'}`}
                disabled={!editable}
                title={editable ? '누르면 과세·비과세가 바뀝니다' : undefined}
              >
                {item.is_taxable ? formatMoney(Math.floor(qty * price * 0.1)) : '비과세'}
              </button>
            </div>
          );
        },
      },
    ];
    if (editable) {
      cols.push({
        id: 'delete',
        header: '',
        size: 48,
        enableSorting: false,
        cell: ({ row }) => (
          <Button variant="ghost" size="sm" aria-label="항목 삭제" className="h-8 w-8 p-0 text-gray-500 hover:bg-red-50 hover:text-red-700" onClick={() => removeItem(row.original.key)}>
            <Trash2 size={14} />
          </Button>
        ),
      });
    }
    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable]);

  // 할인 컬럼
  const discountColumns = useMemo<ColumnDef<EditItemRow, unknown>[]>(() => {
    const cols: ColumnDef<EditItemRow, unknown>[] = [
      {
        id: 'label',
        header: '할인 항목',
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          if (editable) {
            return (
              <Input placeholder="예: 단골 할인, 프로모션" value={item.label} onChange={(e) => updateItem(item.key, 'label', e.target.value)} className="h-8 text-sm" />
            );
          }
          return <span className="text-sm">{item.label}</span>;
        },
      },
      {
        id: 'quantity',
        header: () => <div className="w-full text-right">수량</div>,
        size: 96,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          if (item.discount_mode === 'percent') {
            return <div className="text-right text-sm text-gray-400">-</div>;
          }
          if (editable) {
            return (
              <Input type="number" min={1} value={item.quantity} onChange={(e) => updateItem(item.key, 'quantity', e.target.value)} className="h-8 text-right text-sm w-full" />
            );
          }
          return <div className="text-right text-sm">{item.quantity}</div>;
        },
      },
      {
        id: 'discount_mode',
        header: '유형',
        size: 80,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          if (editable) {
            return (
              <button
                type="button"
                onClick={() => toggleDiscountMode(item.key)}
                className="h-8 px-2 text-xs font-medium border rounded-md hover:bg-gray-50 transition-colors"
              >
                {item.discount_mode === 'percent' ? '%' : '원'}
              </button>
            );
          }
          return <span className="text-xs text-gray-500">{item.discount_mode === 'percent' ? '%' : '원'}</span>;
        },
      },
      {
        id: 'discount_price',
        header: () => <div className="w-full text-right">할인값</div>,
        size: 128,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const value = Math.abs(parseFloat(item.unit_price) || 0);
          if (editable) {
            return (
              <div className="flex items-center gap-1">
                <Input
                  type="number" min={0}
                  value={String(value)}
                  onChange={(e) => updateItem(item.key, 'unit_price', e.target.value)}
                  className="h-8 text-right text-sm w-full"
                />
                {item.discount_mode === 'percent' && <span className="text-xs text-gray-400 shrink-0">%</span>}
              </div>
            );
          }
          return <div className="text-right text-sm">{item.discount_mode === 'percent' ? `${value}%` : formatMoney(value)}</div>;
        },
      },
      {
        id: 'subtotal',
        header: () => <div className="w-full text-right">할인액</div>,
        size: 128,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          let discountAmount: number;
          if (item.discount_mode === 'percent') {
            const pct = parseFloat(item.unit_price) || 0;
            discountAmount = Math.round(preDiscountTotal * pct / 100);
          } else {
            const qty = parseInt(item.quantity, 10) || 0;
            const price = Math.abs(parseFloat(item.unit_price) || 0);
            discountAmount = qty * price;
          }
          return <div className="text-right text-sm font-medium text-red-600">{formatMoney(-discountAmount)}</div>;
        },
      },
      {
        id: 'tax',
        header: () => <div className="w-full text-right">부가세</div>,
        size: 96,
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          let discountAmt: number;
          if (item.discount_mode === 'percent') {
            const pct = parseFloat(item.unit_price) || 0;
            discountAmt = Math.round(preDiscountTotal * pct / 100);
          } else {
            const qty = parseInt(item.quantity, 10) || 0;
            const price = Math.abs(parseFloat(item.unit_price) || 0);
            discountAmt = qty * price;
          }
          return (
            <div className="text-right">
              <button
                type="button"
                onClick={() => { if (editable) updateItem(item.key, 'is_taxable', !item.is_taxable); }}
                className={`text-sm ${editable ? 'underline decoration-gray-300 underline-offset-4 hover:text-blue-700' : ''} ${item.is_taxable ? 'text-red-600' : 'text-gray-400'}`}
                disabled={!editable}
                title={editable ? '누르면 과세·비과세가 바뀝니다' : undefined}
              >
                {item.is_taxable ? formatMoney(-Math.floor(discountAmt * 0.1)) : '비과세'}
              </button>
            </div>
          );
        },
      },
    ];
    if (editable) {
      cols.push({
        id: 'delete',
        header: '',
        size: 48,
        enableSorting: false,
        cell: ({ row }) => (
          <Button variant="ghost" size="sm" aria-label="항목 삭제" className="h-8 w-8 p-0 text-gray-500 hover:bg-red-50 hover:text-red-700" onClick={() => removeItem(row.original.key)}>
            <Trash2 size={14} />
          </Button>
        ),
      });
    }
    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, preDiscountTotal]);

  // 좁은 화면에서 표 대신 쓰는 한 항목
  function renderItemCard(item: EditItemRow) {
    const qty = parseInt(item.quantity, 10) || 0;
    const price = Math.abs(parseFloat(item.unit_price) || 0);
    const isDiscount = item.type === 'discount';
    const isPercent = isDiscount && item.discount_mode === 'percent';
    const amount = isPercent ? Math.round(preDiscountTotal * price / 100) : qty * price;
    const amountText = formatMoney(isDiscount ? -amount : amount);

    if (!editable) {
      return (
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="min-w-0">
            <span className="block text-gray-900">{item.label || '-'}</span>
            <span className="block text-[13px] text-gray-500">
              {isPercent ? `${price}%` : `${formatMoney(price)}, ${qty}개`}{!item.is_taxable && ', 비과세'}
            </span>
          </span>
          <span className={cn('flex-shrink-0 font-semibold tabular-nums', isDiscount && 'text-red-700')}>{amountText}</span>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {item.type === 'product' ? (
            <Select value={item.product_id ?? ''} onValueChange={(v) => handleProductChange(item.key, v)}>
              <SelectTrigger aria-label="제품" className="!h-11 w-full min-w-0 flex-1"><SelectValue placeholder="제품 선택" /></SelectTrigger>
              <SelectContent>
                {products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : (
            <Input aria-label="항목명" placeholder="항목명" value={item.label} onChange={(e) => updateItem(item.key, 'label', e.target.value)} className="h-11 flex-1" />
          )}
          <Button variant="ghost" aria-label="항목 삭제" className="h-11 w-11 text-gray-500 hover:text-red-700" onClick={() => removeItem(item.key)}>
            <Trash2 size={16} />
          </Button>
        </div>
        <div className="flex items-end gap-2">
          <label className={cn('text-[13px] text-gray-500', isDiscount ? 'w-24' : 'w-28')}>
            {isDiscount ? '할인값' : '단가'}
            <Input type="number" min={0} value={isDiscount ? String(price) : item.unit_price} onChange={(e) => updateItem(item.key, 'unit_price', e.target.value)} className="mt-1 h-11 text-right text-gray-900" />
          </label>
          {isDiscount && (
            <button type="button" onClick={() => toggleDiscountMode(item.key)} aria-label="할인 단위 바꾸기" className="h-11 w-11 rounded-md border border-input bg-white text-sm">
              {isPercent ? '%' : '원'}
            </button>
          )}
          {!isPercent && (
            <label className={cn('text-[13px] text-gray-500', isDiscount ? 'w-14' : 'w-[72px]')}>
              수량
              <Input type="number" min={1} value={item.quantity} onChange={(e) => updateItem(item.key, 'quantity', e.target.value)} className="mt-1 h-11 text-right text-gray-900" />
            </label>
          )}
          <span className={cn('ml-auto pb-3 text-sm font-semibold whitespace-nowrap tabular-nums', isDiscount && 'text-red-700')}>{amountText}</span>
        </div>
        <label className="flex min-h-11 w-fit items-center gap-2 text-[13px] text-gray-600">
          <input type="checkbox" checked={item.is_taxable} onChange={() => updateItem(item.key, 'is_taxable', !item.is_taxable)} className="accent-primary" />
          부가세 적용
        </label>
      </div>
    );
  }

  const sections = [
    {
      title: '제품', addLabel: '제품 추가', onAdd: addProductItem, columns: productColumns, rows: productRows, empty: '제품 항목이 없습니다',
      total: productSubtotal, tax: productTax, tone: undefined,
    },
    {
      title: '기타 비용', addLabel: '비용 추가', onAdd: addCustomItem, columns: customColumns, rows: customRows, empty: '기타 비용이 없습니다',
      total: customSubtotal, tax: customTax, tone: undefined,
    },
    {
      title: '할인', addLabel: '할인 추가', onAdd: addDiscountItem, columns: discountColumns, rows: discountRows, empty: '할인이 없습니다',
      total: -discountTotal, tax: -discountTax, tone: 'discount' as const,
    },
  ];

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref="/quotations"
        backLabel="견적서"
        title={quotation.companies?.name ?? quotation.number}
        badges={<Badge variant={QUOTATION_STATUS_VARIANT[quotation.status]}>{QUOTATION_STATUS_LABEL[quotation.status]}</Badge>}
        meta={`${quotation.number}, ${dayjs(quotation.issued_at).format('YYYY.MM.DD')} 발행`}
      >
        <ShareToChat entityType="quotation" entityId={quotation.id} label={quotation.number} />
        <Select
          value={quotation.status}
          onValueChange={(v) => handleStatusChange(v as QuotationStatus)}
          disabled={isPending}
        >
          <SelectTrigger aria-label="견적서 상태 변경" className="!h-11 w-24 sm:!h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            {QUOTATION_STATUSES.map((s) => <SelectItem key={s} value={s}>{QUOTATION_STATUS_LABEL[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" className="h-11 sm:h-9" onClick={handleDownload} disabled={isPending}>
          <Download size={15} /> PDF
        </Button>
        <Button className="h-11 sm:h-9" onClick={handleSend} disabled={isPending}>
          <Send size={15} /> 이메일 발송
        </Button>
      </DetailHeader>

      <HeroPanel
        label="견적 합계 (부가세 포함)"
        headline={formatMoney(subtotal + tax)}
        note={editable ? undefined : quotation.status === 'confirmed' ? '확정한 견적서라 고칠 수 없습니다' : '수주가 확정되어 고칠 수 없습니다'}
      >
        <StepTrack
          label="견적 진행 단계"
          steps={QUOTATION_STATUSES.map((s) => QUOTATION_STATUS_LABEL[s])}
          current={QUOTATION_STATUSES.indexOf(quotation.status)}
        />
      </HeroPanel>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <div className="min-w-0 space-y-5">
          {sections.map((section) => (
            <Panel
              key={section.title}
              title={section.title}
              caption={section.rows.length > 0 ? `${section.rows.length}건` : undefined}
              flush={section.rows.length > 0}
              action={editable && (
                <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={section.onAdd}>
                  <Plus size={14} /> {section.addLabel}
                </Button>
              )}
            >
              {section.rows.length === 0 ? (
                <p className="text-sm text-gray-500">{section.empty}</p>
              ) : (
                <>
                  <DataTable columns={section.columns} data={section.rows} renderCard={renderItemCard} />
                  <div className="border-t border-gray-100 px-5 py-4">
                    <AmountRows
                      className="ml-auto sm:max-w-xs"
                      rows={[
                        { label: '소계', value: formatMoney(section.total), tone: section.tone },
                        ...(section.tax !== 0 ? [{ label: '부가세 포함', value: formatMoney(section.total + section.tax), tone: section.tone }] : []),
                      ]}
                    />
                  </div>
                </>
              )}
            </Panel>
          ))}
        </div>

        <div className="grid min-w-0 gap-5 md:grid-cols-2 xl:sticky xl:top-5 xl:grid-cols-1">
          <Panel title="금액">
            <AmountRows
              rows={[
                { label: '공급가액', value: formatMoney(subtotal) },
                { label: '부가세 (과세 항목 10%)', value: formatMoney(tax) },
                { label: '합계', value: formatMoney(subtotal + tax), tone: 'total' },
              ]}
            />
          </Panel>
          <Panel title="견적 정보">
            <InfoRows
              rows={[
                {
                  label: '거래처',
                  value: quotation.companies && (
                    <Link href={`/companies/${quotation.companies.id}`} className="font-medium text-blue-700 hover:underline">{quotation.companies.name}</Link>
                  ),
                },
                { label: '발행인', value: quotation.issued_by },
                { label: '발행일', value: dayjs(quotation.issued_at).format('YYYY.MM.DD') },
                {
                  label: '연결 수주',
                  value: quotation.order_id && (
                    <Link href={`/orders/${quotation.order_id}`} className="font-medium text-blue-700 hover:underline">
                      {quotation.orders?.order_number ?? '수주 보기'}
                    </Link>
                  ),
                },
              ]}
            />
          </Panel>
        </div>
      </div>

      {/* 레코드 스레드 — 이 견적서에 붙는 대화 + 역링크 */}
      <Panel>
        <RecordThread entityType="quotation" entityId={quotation.id} entityLabel={quotation.number} />
      </Panel>

      {editable && dirty && <UnsavedBar saving={isPending} onSave={handleSave} />}
    </div>
  );
}
