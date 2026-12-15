'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import Field from '@/components/Field';
import { createAsRequest } from '@/actions/asRequests';
import PartPicker from './PartPicker';

interface Props {
  companies: { id: string; name: string }[];
  products: { id: string; name: string; barcode: string }[];
  currentUserName: string;
  onClose: () => void;
}

const input = 'h-11 sm:h-9';
const nativeSelect = 'h-11 w-full min-w-0 rounded-md border border-input bg-white px-3 text-sm sm:h-9';

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0 border-t border-gray-100 pt-4 first:border-t-0 first:pt-0">
      <legend className="float-left mb-3 w-full text-sm font-semibold text-gray-900">{title}</legend>
      <div className="clear-both grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export default function CreateAsDialog({ companies, products, currentUserName, onClose }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [parts, setParts] = useState<string[]>([]);
  const [productName, setProductName] = useState('');

  function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    parts.forEach((p) => fd.append('defective_parts', p));
    startTransition(async () => {
      const result = await createAsRequest(fd);
      if (result.error) { toast.error(result.error); return; }
      toast.success('A/S 접수 완료');
      onClose();
      router.refresh();
      if (result.id) router.push(`/as/${result.id}`);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>A/S 접수</DialogTitle></DialogHeader>
        <form onSubmit={handleCreate} className="min-w-0 space-y-5">
          <Group title="제품과 증상">
            <Field label="등록된 제품에서 고르기" htmlFor="as-product" optional>
              <select
                id="as-product"
                name="product_id"
                defaultValue=""
                onChange={(e) => setProductName(products.find((p) => p.id === e.target.value)?.name ?? '')}
                className={nativeSelect}
              >
                <option value="">고르지 않음</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="제품명" htmlFor="as-product-name">
              <Input id="as-product-name" name="product_name" required value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="예) 스캐너 HS-200" className={input} />
            </Field>
            <Field label="시리얼 번호" htmlFor="as-serial" optional className="sm:col-span-2">
              <Input id="as-serial" name="serial_number" placeholder="적으면 남은 보증 기간이 같이 나옵니다" className={input} />
            </Field>
            <Field label="증상" htmlFor="as-symptom" className="sm:col-span-2">
              <Textarea id="as-symptom" name="symptom" required rows={3} placeholder="고객이 말한 증상을 그대로 적어 주세요" className="min-h-24" />
            </Field>
            <Field label="고장 부위" optional className="sm:col-span-2">
              <PartPicker selected={parts} onToggle={(part) => setParts((prev) => (prev.includes(part) ? prev.filter((p) => p !== part) : [...prev, part]))} />
            </Field>
          </Group>

          <Group title="고객">
            <Field label="거래처" htmlFor="as-company" optional className="sm:col-span-2">
              <select id="as-company" name="company_id" defaultValue="" className={nativeSelect}>
                <option value="">고르지 않음</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="이름" htmlFor="as-customer" optional><Input id="as-customer" name="customer_name" className={input} /></Field>
            <Field label="연락처" htmlFor="as-phone" optional><Input id="as-phone" name="customer_phone" type="tel" placeholder="010-0000-0000" className={input} /></Field>
          </Group>

          <Group title="처리">
            <Field label="담당자" htmlFor="as-assignee" optional><Input id="as-assignee" name="assigned_to" defaultValue={currentUserName} className={input} /></Field>
            <Field label="완료 예정일" htmlFor="as-due" optional><Input id="as-due" name="estimated_completion_at" type="date" className={input} /></Field>
            <Field label="수리 비용 (원)" htmlFor="as-cost" optional><Input id="as-cost" name="repair_cost" type="number" min={0} placeholder="0" className={input} /></Field>
          </Group>

          <DialogFooter>
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={isPending}>{isPending ? '접수 중...' : '접수'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
