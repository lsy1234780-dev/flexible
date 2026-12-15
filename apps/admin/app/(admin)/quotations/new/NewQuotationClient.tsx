'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Plus, Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createQuotation } from '@/actions/quotations';
import { getCompanyProductPrices } from '@/actions/companies';
import type { Company, Product } from '@/types/database';
import { formatMoney } from '@/lib/money';
import AmountRows from '@/components/AmountRows';
import DetailHeader from '@/components/DetailHeader';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import QuoteLineRow from './QuoteLineRow';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';

interface Props {
  companies: Company[];
  products: Product[];
  demoMode?: boolean;
}

interface DeviceItem {
  product_id: string;
  quantity: number;
  unit_price: number;
  is_taxable: boolean;
}

interface OptionItem {
  label: string;
  quantity: number;
  unit_price: number;
  is_taxable: boolean;
}

const EMPTY_DEVICE: DeviceItem = { product_id: '', quantity: 1, unit_price: 0, is_taxable: true };
const EMPTY_OPTION: OptionItem = { label: '', quantity: 1, unit_price: 0, is_taxable: true };

export default function NewQuotationClient({ companies, products, demoMode = false }: Props) {
  const router = useRouter();
  const [companyId, setCompanyId] = useState('');
  const [priceMap, setPriceMap] = useState<Record<string, number>>({});
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [deviceItems, setDeviceItems] = useState<DeviceItem[]>([{ ...EMPTY_DEVICE }]);
  const [optionItems, setOptionItems] = useState<OptionItem[]>([]);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [mobileView, setMobileView] = useState<'form' | 'preview'>('form');

  async function handleCompanyChange(id: string) {
    setCompanyId(id);
    setDeviceItems([{ ...EMPTY_DEVICE }]);
    setOptionItems([]);
    setPreviewUrl(null);

    if (!id) { setPriceMap({}); return; }

    if (demoMode) {
      // 데모 모드: 제품 base_price를 단가 맵으로 사용
      const map: Record<string, number> = {};
      products.forEach((p) => { map[p.id] = p.base_price; });
      setPriceMap(map);
      return;
    }

    setLoadingPrices(true);
    try {
      const map = await getCompanyProductPrices(id);
      setPriceMap(map);
    } catch {
      toast.error('업체 단가를 불러오지 못했습니다');
      setPriceMap({});
    } finally {
      setLoadingPrices(false);
    }
  }

  function getEffectivePrice(productId: string): number {
    return priceMap[productId] ?? products.find((p) => p.id === productId)?.base_price ?? 0;
  }

  // ── 제품 항목 ──────────────────────────────────
  function addDevice() {
    setDeviceItems((prev) => [...prev, { ...EMPTY_DEVICE }]);
    setPreviewUrl(null);
  }

  function removeDevice(index: number) {
    setDeviceItems((prev) => prev.filter((_, i) => i !== index));
    setPreviewUrl(null);
  }

  function updateDevice(index: number, field: keyof DeviceItem, value: string | number) {
    setDeviceItems((prev) => {
      const next = [...prev];
      if (field === 'product_id') {
        const pid = String(value);
        next[index] = { ...next[index], product_id: pid, unit_price: getEffectivePrice(pid) };
      } else if (field === 'is_taxable') {
        next[index] = { ...next[index], is_taxable: !!value };
      } else {
        next[index] = { ...next[index], [field]: Number(value) };
      }
      return next;
    });
    setPreviewUrl(null);
  }

  // ── 옵션 항목 ──────────────────────────────────
  function addOption() {
    setOptionItems((prev) => [...prev, { ...EMPTY_OPTION }]);
    setPreviewUrl(null);
  }

  function removeOption(index: number) {
    setOptionItems((prev) => prev.filter((_, i) => i !== index));
    setPreviewUrl(null);
  }

  function updateOption(index: number, field: keyof OptionItem, value: string | number) {
    setOptionItems((prev) => {
      const next = [...prev];
      if (field === 'is_taxable') {
        next[index] = { ...next[index], is_taxable: !!value };
      } else {
        next[index] = { ...next[index], [field]: field === 'label' ? String(value) : Number(value) };
      }
      return next;
    });
    setPreviewUrl(null);
  }

  // ── 금액 계산 ──────────────────────────────────
  const deviceTotal = deviceItems.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);
  const optionTotal = optionItems.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);
  const subtotal = deviceTotal + optionTotal;
  const taxableTotal = [
    ...deviceItems.filter((i) => i.is_taxable),
    ...optionItems.filter((i) => i.is_taxable),
  ].reduce((sum, i) => sum + i.quantity * i.unit_price, 0);
  const tax = Math.floor(taxableTotal * 0.1);

  function validate(): boolean {
    if (!companyId) { toast.error('업체를 선택하세요'); return false; }
    if (deviceItems.length === 0) { toast.error('제품 항목을 최소 1개 추가하세요'); return false; }
    if (deviceItems.some((i) => !i.product_id)) { toast.error('제품를 모두 선택하세요'); return false; }
    if (optionItems.some((i) => !i.label.trim())) { toast.error('옵션 항목명을 모두 입력하세요'); return false; }
    return true;
  }

  function buildAllItems() {
    return [
      ...deviceItems.map((i) => ({ product_id: i.product_id, label: null as string | null, quantity: i.quantity, unit_price: i.unit_price, is_taxable: i.is_taxable })),
      ...optionItems.map((i) => ({ product_id: null as string | null, label: i.label, quantity: i.quantity, unit_price: i.unit_price, is_taxable: i.is_taxable })),
    ];
  }

  async function handlePreview() {
    if (!validate()) return;
    const company = companies.find((c) => c.id === companyId);
    if (!company) return;

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setLoadingPreview(true);
    setMobileView('preview');

    try {
      const res = await fetch('/api/quotations/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId, companyName: company.name, items: buildAllItems() }),
      });
      if (!res.ok) { toast.error('미리보기 생성 실패'); return; }
      const blob = await res.blob();
      setPreviewUrl(URL.createObjectURL(blob));
    } catch {
      toast.error('미리보기 생성 중 오류가 발생했습니다');
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleSave() {
    if (demoMode) { toast.info('데모 모드에서는 저장할 수 없습니다'); return; }
    if (!validate()) return;
    setIsSaving(true);
    try {
      const result = await createQuotation(companyId, buildAllItems());
      if (result.error) { toast.error(result.error); return; }
      toast.success(`견적서 ${result.number} 저장됨`);
      router.push('/quotations');
    } finally {
      setIsSaving(false);
    }
  }

  function handleDownload() {
    if (!previewUrl) return;
    const company = companies.find((c) => c.id === companyId);
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `견적서_${company?.name ?? ''}_미리보기.pdf`;
    a.click();
  }

  function handlePrint() {
    const iframe = document.getElementById('preview-iframe') as HTMLIFrameElement | null;
    iframe?.contentWindow?.print();
  }

  const visibleProducts = companyId
    ? products.filter((p) => priceMap[p.id] !== undefined)
    : products;

  return (
    <div className="flex flex-col lg:h-[calc(100vh-3rem)] lg:flex-row lg:gap-5">
      {/* 좁은 화면에서는 입력과 미리보기를 번갈아 본다 */}
      <div className="mb-4 lg:hidden">
        <Segmented
          label="견적서 작성 화면"
          value={mobileView}
          onChange={setMobileView}
          options={[['form', '입력'], ['preview', '미리보기']]}
        />
      </div>
      {/* ── 왼쪽: 입력 폼 ─────────────────────────── */}
      <div className={cn('space-y-4 lg:block lg:w-1/2 lg:overflow-y-auto lg:p-1', mobileView !== 'form' && 'hidden')}>
        <DetailHeader backHref="/quotations" backLabel="견적서" title="견적서 작성" />

        <Panel title="받는 거래처">
          <Select value={companyId} onValueChange={handleCompanyChange}>
            <SelectTrigger aria-label="받는 거래처" className="!h-11 w-full sm:!h-9"><SelectValue placeholder="거래처 선택" /></SelectTrigger>
            <SelectContent>
              {companies.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {loadingPrices && <p className="mt-2 text-[13px] text-gray-500">이 거래처의 단가를 불러오는 중입니다</p>}
          {!companyId && <p className="mt-2 text-[13px] text-gray-500">거래처를 고르면 그 거래처의 단가로 제품을 담을 수 있습니다</p>}
        </Panel>

        {companyId && !loadingPrices && (
          <>
            <Panel
              title="제품"
              caption={formatMoney(deviceTotal)}
              action={<Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={addDevice}><Plus size={14} /> 제품 추가</Button>}
            >
              <ul className="divide-y divide-gray-100">
                {deviceItems.map((item, index) => (
                  <QuoteLineRow
                    key={index}
                    quantity={item.quantity}
                    unitPrice={item.unit_price}
                    taxable={item.is_taxable}
                    onQuantityChange={(v) => updateDevice(index, 'quantity', v)}
                    onPriceChange={(v) => updateDevice(index, 'unit_price', v)}
                    onTaxableChange={(v) => updateDevice(index, 'is_taxable', v ? 1 : 0)}
                    onRemove={() => removeDevice(index)}
                    removable={deviceItems.length > 1}
                  >
                    <Select value={item.product_id} onValueChange={(v) => updateDevice(index, 'product_id', v)}>
                      <SelectTrigger aria-label="제품" className="!h-11 w-full sm:!h-9"><SelectValue placeholder="제품 선택" /></SelectTrigger>
                      <SelectContent>
                        {visibleProducts.map((p) => (
                          <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </QuoteLineRow>
                ))}
              </ul>
            </Panel>

            <Panel
              title="옵션"
              caption={optionItems.length > 0 ? formatMoney(optionTotal) : undefined}
              action={<Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={addOption}><Plus size={14} /> 옵션 추가</Button>}
            >
              {optionItems.length === 0 ? (
                <p className="text-sm text-gray-500">설치비, 케이블, 보증 연장처럼 제품이 아닌 항목을 더할 수 있습니다</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {optionItems.map((item, index) => (
                    <QuoteLineRow
                      key={index}
                      quantity={item.quantity}
                      unitPrice={item.unit_price}
                      taxable={item.is_taxable}
                      onQuantityChange={(v) => updateOption(index, 'quantity', v)}
                      onPriceChange={(v) => updateOption(index, 'unit_price', v)}
                      onTaxableChange={(v) => updateOption(index, 'is_taxable', v ? 1 : 0)}
                      onRemove={() => removeOption(index)}
                    >
                      <Input aria-label="옵션명" placeholder="예: 설치비" value={item.label} onChange={(e) => updateOption(index, 'label', e.target.value)} className="h-11 sm:h-9" />
                    </QuoteLineRow>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="금액">
              <AmountRows
                rows={[
                  { label: '공급가액', value: formatMoney(subtotal) },
                  ...(taxableTotal !== subtotal ? [{ label: '과세 대상', value: formatMoney(taxableTotal) }] : []),
                  { label: '부가세 10%', value: formatMoney(tax) },
                  { label: '합계', value: formatMoney(subtotal + tax), tone: 'total' },
                ]}
              />
            </Panel>
          </>
        )}

        <div className="flex gap-2">
          <Button className="h-11 flex-1" variant="outline" onClick={handlePreview} disabled={!companyId || loadingPrices || loadingPreview}>
            {loadingPreview ? '만드는 중...' : 'PDF 미리보기'}
          </Button>
          <Button className="h-11 flex-1" onClick={handleSave} disabled={isSaving || !companyId || loadingPrices}>
            {isSaving ? '저장 중...' : '초안으로 저장'}
          </Button>
        </div>
      </div>

      {/* ── 오른쪽: PDF 미리보기 ─────────────────── */}
      <div className={cn('h-[calc(100dvh-11rem)] flex-col overflow-hidden rounded-2xl bg-[#e1e7f1] lg:flex lg:h-auto lg:w-1/2', mobileView === 'preview' ? 'flex' : 'hidden')}>
        <div className="flex items-center justify-between border-b border-gray-100 bg-white px-5 py-2.5">
          <h2 className="font-semibold tracking-tight text-gray-900">PDF 미리보기</h2>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleDownload} disabled={!previewUrl} className="h-11 sm:h-8">
              <Download size={14} /> 다운로드
            </Button>
            <Button variant="outline" size="sm" onClick={handlePrint} disabled={!previewUrl} className="h-11 sm:h-8">
              <Printer size={14} /> 인쇄
            </Button>
          </div>
        </div>

        <div className="flex-1 relative">
          {loadingPreview && (
            <div className="absolute inset-0 flex items-center justify-center">
              <p className="text-sm text-gray-600">PDF를 만드는 중입니다</p>
            </div>
          )}
          {!loadingPreview && !previewUrl && (
            <div className="absolute inset-0 flex items-center justify-center">
              <EmptyState title="아직 미리보기가 없습니다" description="항목을 채우고 PDF 미리보기를 누르면 여기에 나타납니다." />
            </div>
          )}
          {previewUrl && (
            <iframe
              id="preview-iframe"
              src={previewUrl}
              className="w-full h-full border-0"
              title="견적서 미리보기"
            />
          )}
        </div>
      </div>
    </div>
  );
}
