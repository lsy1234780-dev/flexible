'use client';

import { useState, useTransition, useEffect } from 'react';
import { toast } from 'sonner';
import {
  X, Loader2, Plus, Trash2, ChevronDown,
} from 'lucide-react';
import {
  getReceivingOrderDetail, confirmReceivingOrder,
} from '@/actions/receiving';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import WarehouseLocationPicker from '@/components/WarehouseLocationPicker';
import dayjs from 'dayjs';
import { confirmDialog } from '@/lib/confirmDialog';
import { cn } from '@/lib/utils';

// ── 타입 ──

interface ReceivingItemDetail {
  id: string;
  product_id: string;
  expected_quantity: number;
  received_quantity: number;
  products: { id: string; name: string; barcode: string } | null;
}

interface OrderDetail {
  id: string;
  title: string | null;
  status: string;
  memo: string | null;
  created_at: string;
  completed_at: string | null;
  receiving_items: ReceivingItemDetail[];
}

// 항목별 확정 폼 데이터
interface ItemConfirmData {
  receiving_item_id: string;
  product_id: string;
  productName: string;
  receivedQty: number;
  lots: { quantity: number; manufactured_at: string }[];
  serialText: string; // textarea 원본 (줄바꿈 구분)
}

interface Props {
  orderId: string;
  onClose: () => void;
  onConfirmed: () => void;
}

export default function ReceivingConfirmPanel({ orderId, onClose, onConfirmed }: Props) {
  const [isPending, startTransition] = useTransition();
  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [itemForms, setItemForms] = useState<ItemConfirmData[]>([]);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const [generateUnitBarcode, setGenerateUnitBarcode] = useState(false);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [locationId, setLocationId] = useState<string | null>(null);

  // 데이터 로드
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getReceivingOrderDetail(orderId);
        if (cancelled) return;
        const detail = data as unknown as OrderDetail;
        setOrder(detail);

        // 항목별 폼 초기화
        const forms: ItemConfirmData[] = detail.receiving_items
          .filter((item) => item.received_quantity > 0)
          .map((item) => {
            const product = item.products as unknown as { id: string; name: string; barcode: string } | null;
            return {
              receiving_item_id: item.id,
              product_id: item.product_id,
              productName: product?.name ?? '-',
              receivedQty: item.received_quantity,
              lots: [{ quantity: item.received_quantity, manufactured_at: dayjs().format('YYYY-MM-DD') }],
              serialText: '',
            };
          });
        setItemForms(forms);
        if (forms.length > 0) setExpandedItem(forms[0].receiving_item_id);
      } catch {
        toast.error('입고지시서 조회 실패');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [orderId]);

  // LOT 그룹 추가
  function addLot(itemId: string) {
    setItemForms((prev) => prev.map((f) => {
      if (f.receiving_item_id !== itemId) return f;
      return { ...f, lots: [...f.lots, { quantity: 1, manufactured_at: dayjs().format('YYYY-MM-DD') }] };
    }));
  }

  // LOT 그룹 삭제
  function removeLot(itemId: string, lotIdx: number) {
    setItemForms((prev) => prev.map((f) => {
      if (f.receiving_item_id !== itemId) return f;
      return { ...f, lots: f.lots.filter((_, i) => i !== lotIdx) };
    }));
  }

  // LOT 수량 변경
  function updateLotQty(itemId: string, lotIdx: number, qty: number) {
    setItemForms((prev) => prev.map((f) => {
      if (f.receiving_item_id !== itemId) return f;
      const lots = f.lots.map((l, i) => i === lotIdx ? { ...l, quantity: Math.max(1, qty) } : l);
      return { ...f, lots };
    }));
  }

  // LOT 제조일 변경
  function updateLotDate(itemId: string, lotIdx: number, date: string) {
    setItemForms((prev) => prev.map((f) => {
      if (f.receiving_item_id !== itemId) return f;
      const lots = f.lots.map((l, i) => i === lotIdx ? { ...l, manufactured_at: date } : l);
      return { ...f, lots };
    }));
  }

  // 시리얼 텍스트 변경
  function updateSerialText(itemId: string, text: string) {
    setItemForms((prev) => prev.map((f) =>
      f.receiving_item_id === itemId ? { ...f, serialText: text } : f,
    ));
  }

  // 시리얼 파싱 (줄바꿈 구분)
  function parseSerials(text: string): string[] {
    return text
      .split(/[\r\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  // 검증 — 시리얼은 경고만 (LOT/제조일은 필수)
  function validate(): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    for (const f of itemForms) {
      const serials = parseSerials(f.serialText);

      // 시리얼 개수 체크 — 경고 (블로커 아님)
      if (serials.length === 0) {
        warnings.push(`${f.productName}: 시리얼을 입력하지 않았습니다.`);
      } else if (serials.length < f.receivedQty) {
        warnings.push(`${f.productName}: 시리얼 개수가 모자랍니다. (${serials.length}/${f.receivedQty}개)`);
      } else if (serials.length > f.receivedQty) {
        warnings.push(`${f.productName}: 시리얼 초과 — 입고 수량(${f.receivedQty}개)만 적용되고 나머지는 무시됩니다.`);
      }

      // 중복 시리얼 체크
      if (serials.length > 0) {
        const unique = new Set(serials);
        if (unique.size !== serials.length) {
          errors.push(`${f.productName}: 중복된 시리얼이 있습니다.`);
        }
      }

      // LOT 수량 합 체크 — 필수
      const lotTotal = f.lots.reduce((s, l) => s + l.quantity, 0);
      if (lotTotal !== f.receivedQty) {
        errors.push(`${f.productName}: LOT 수량 합(${lotTotal})이 입고 수량(${f.receivedQty})과 다릅니다.`);
      }

      // LOT 제조일 체크 — 필수
      for (const lot of f.lots) {
        if (!lot.manufactured_at) {
          errors.push(`${f.productName}: LOT 제조일을 입력하세요.`);
          break;
        }
      }
    }

    return { errors, warnings };
  }

  // 확정 처리
  async function handleConfirm() {
    const { errors, warnings } = validate();

    // 필수 에러는 블로커
    if (errors.length > 0) {
      toast.error(errors[0]);
      return;
    }

    // 시리얼 경고가 있으면 전부 확인 필요
    if (warnings.length > 0) {
      const msg = warnings.join('\n');
      if (!await confirmDialog(msg, { title: '확인이 필요한 항목이 있습니다. 그래도 확정하시겠습니까?', confirmLabel: '확정' })) return;
    } else {
      if (!await confirmDialog('입고를 확정하시겠습니까?\n시리얼 생성 + LOT 지정 + 재고 반영이 진행됩니다.')) return;
    }

    startTransition(async () => {
      const confirmItems = itemForms.map((f) => {
        const serials = parseSerials(f.serialText);
        return {
          receiving_item_id: f.receiving_item_id,
          product_id: f.product_id,
          lots: f.lots,
          // 초과분 잘라냄
          manufacturer_serials: serials.slice(0, f.receivedQty),
        };
      });

      const result = await confirmReceivingOrder(orderId, confirmItems, {
        generateUnitBarcode,
        warehouse_id: warehouseId,
        location_id: locationId,
      });
      if (result.error) {
        toast.error(result.error);
      } else {
        if (result.partial) {
          toast.success(`부분 입고 확정 (${result.totalReceived}/${result.totalExpected})`);
          toast.info('미입고분 → 잔여 지시서 자동 생성됨');
        } else {
          toast.success('입고 확정 완료');
        }
        onConfirmed();
      }
    });
  }

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 bg-[#0b1733]/45 flex items-center justify-center">
        <div className="bg-white rounded-2xl p-8">
          <Loader2 size={24} className="mx-auto animate-spin text-blue-700" />
          <p className="mt-2 text-sm text-gray-600">불러오는 중...</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="fixed inset-0 z-50 bg-[#0b1733]/45 flex items-center justify-center">
        <div className="bg-white rounded-2xl p-8">
          <p className="text-sm text-gray-900">입고지시서를 찾을 수 없습니다</p>
          <Button variant="outline" className="mt-4 h-11 w-full sm:h-9" onClick={onClose}>닫기</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0b1733]/45 flex items-end sm:items-center justify-center">
      <div role="dialog" aria-modal="true" aria-label="입고 확정" className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* 헤더 */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-gray-900">입고 확정</h2>
            <p className="mt-0.5 text-[13px] break-keep text-gray-500">
              {order.title ?? dayjs(order.created_at).format('MM.DD') + ' 입고'}. LOT과 시리얼을 확인하고 확정하면 재고에 반영됩니다.
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="닫기" className="h-11 w-11 shrink-0 text-gray-500 sm:h-8 sm:w-8" onClick={onClose}>
            <X size={18} />
          </Button>
        </div>

        {/* 본문 */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 sm:px-6">
          {itemForms.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">입고된 항목이 없습니다</p>
          ) : (
            itemForms.map((form) => {
              const isExpanded = expandedItem === form.receiving_item_id;
              const serials = parseSerials(form.serialText);
              const serialOk = serials.length === form.receivedQty;
              const serialOver = serials.length > form.receivedQty;
              const serialNone = serials.length === 0;
              const serialVariant = serialOk ? 'success' as const : serialNone ? 'secondary' as const : 'warning' as const;
              const lotTotal = form.lots.reduce((s, l) => s + l.quantity, 0);
              const lotOk = lotTotal === form.receivedQty && form.lots.every((l) => l.manufactured_at);

              return (
                <div key={form.receiving_item_id} className="overflow-hidden rounded-xl border border-gray-200">
                  {/* 항목 헤더 */}
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedItem(isExpanded ? null : form.receiving_item_id)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 bg-[#f7f9fc] px-4 py-3 text-left hover:bg-[#eef2f9]"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold break-keep text-gray-900">{form.productName}</span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[13px] text-gray-600 tabular-nums">{form.receivedQty}개 입고</span>
                        <Badge variant={serialVariant}>
                          시리얼 {serials.length}/{form.receivedQty}{serialNone && ' 미입력'}{serialOver && ' 초과'}
                        </Badge>
                        <Badge variant={lotOk ? 'success' : 'warning'}>LOT {form.lots.length}건</Badge>
                      </span>
                    </span>
                    <ChevronDown size={18} className={cn('shrink-0 text-gray-500 transition-transform', isExpanded && 'rotate-180')} />
                  </button>

                  {/* 확장 폼 */}
                  {isExpanded && (
                    <div className="space-y-5 px-4 py-4">
                      {/* LOT 그룹 */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-sm font-medium text-gray-900">LOT (제조일별 수량)</p>
                          <button
                            type="button"
                            onClick={() => addLot(form.receiving_item_id)}
                            className="flex min-h-11 items-center gap-1 text-[13px] font-medium text-blue-700 hover:underline sm:min-h-8"
                          >
                            <Plus size={14} /> LOT 나누기
                          </button>
                        </div>
                        <div className="space-y-2">
                          {form.lots.map((lot, lotIdx) => (
                            <div key={lotIdx} className="flex flex-wrap items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                value={lot.quantity}
                                onChange={(e) => updateLotQty(form.receiving_item_id, lotIdx, parseInt(e.target.value, 10) || 1)}
                                aria-label="LOT 수량"
                                className="h-11 rounded-md border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:h-9 w-20 text-right"
                              />
                              <span className="text-sm text-gray-600">개</span>
                              <input
                                type="date"
                                value={lot.manufactured_at}
                                onChange={(e) => updateLotDate(form.receiving_item_id, lotIdx, e.target.value)}
                                aria-label="제조일"
                                className="h-11 rounded-md border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:h-9 min-w-0 flex-1"
                              />
                              {lot.manufactured_at && (
                                <span className="text-[13px] whitespace-nowrap text-gray-600 tabular-nums">
                                  LOT-{dayjs(lot.manufactured_at).format('YYMMDD')}
                                </span>
                              )}
                              {form.lots.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeLot(form.receiving_item_id, lotIdx)}
                                  aria-label="이 LOT 빼기"
                                  className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8"
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        {lotTotal !== form.receivedQty && (
                          <p className="mt-2 text-[13px] text-red-700">
                            LOT 수량을 더하면 {lotTotal}개입니다. {form.receivedQty}개가 되어야 합니다.
                          </p>
                        )}
                      </div>

                      {/* 시리얼 입력 */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label htmlFor={`serial-${form.receiving_item_id}`} className="text-sm font-medium text-gray-900">
                            제조사 시리얼 <span className="font-normal text-gray-500">한 줄에 하나씩</span>
                          </label>
                          <span className={cn('text-[13px] tabular-nums', serialOk ? 'text-emerald-700' : serialNone ? 'text-gray-500' : 'text-amber-800')}>
                            {form.receivedQty}개 중 {serials.length}개
                          </span>
                        </div>
                        <textarea
                          id={`serial-${form.receiving_item_id}`}
                          value={form.serialText}
                          onChange={(e) => updateSerialText(form.receiving_item_id, e.target.value)}
                          placeholder={`SN-001\nSN-002\nSN-003`}
                          rows={Math.min(8, Math.max(3, form.receivedQty))}
                          className="w-full resize-y rounded-md border border-input bg-white px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        />
                        {serialOver && <p className="mt-1 text-[13px] text-amber-800">입고 수량만큼만 쓰이고, 넘친 시리얼은 무시됩니다.</p>}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* 하단 옵션 + 버튼 */}
        <div className="shrink-0 space-y-3 border-t border-gray-100 bg-[#f7f9fc] px-5 py-4 sm:px-6">
          <WarehouseLocationPicker
            warehouseId={warehouseId}
            locationId={locationId}
            onWarehouseChange={setWarehouseId}
            onLocationChange={setLocationId}
            horizontal
            compact
          />
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700 sm:min-h-9">
              <input
                type="checkbox"
                checked={generateUnitBarcode}
                onChange={(e) => setGenerateUnitBarcode(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              낱개마다 바코드 만들기
            </label>
            <div className="flex items-center gap-2">
              <span className="mr-1 text-[13px] text-gray-600 tabular-nums">
                {itemForms.length}종 {itemForms.reduce((s, f) => s + f.receivedQty, 0)}개
              </span>
              <Button variant="outline" className="h-11 bg-white sm:h-9" onClick={onClose}>취소</Button>
              <Button className="h-11 sm:h-9" onClick={handleConfirm} disabled={isPending}>{isPending ? '처리 중...' : '확정'}</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
