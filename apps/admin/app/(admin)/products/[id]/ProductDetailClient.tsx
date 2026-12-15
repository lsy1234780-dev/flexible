'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { Barcode, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import DetailHeader from '@/components/DetailHeader';
import HeroPanel from '@/components/HeroPanel';
import InfoRows from '@/components/InfoRows';
import ModalBase from '@/components/ModalBase';
import Pager from '@/components/Pager';
import Panel from '@/components/Panel';
import RecordThread from '@/components/RecordThread';
import SearchInput from '@/components/SearchInput';
import SerialTable, { type SerialFilter } from '@/components/serials/SerialTable';
import ShareToChat from '@/components/ShareToChat';
import StockLogTable from '@/components/StockLogTable';
import { updateProduct, deleteProduct } from '@/actions/products';
import { confirmDialog } from '@/lib/confirmDialog';
import { formatMoney } from '@/lib/money';
import { formatProductSize } from '@/lib/productSize';
import type { Product, InventoryLog, Category } from '@/types/database';
import BarcodeModal from '../BarcodeModal';
import ProductForm from '../ProductForm';

interface ProductWithLogs extends Product {
  inventory_logs: InventoryLog[];
}

interface Props {
  product: ProductWithLogs;
  categories: Category[];
}

const LOG_PAGE_SIZE = 10;

export default function ProductDetailClient({ product, categories }: Props) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [logSearch, setLogSearch] = useState('');
  const [logPage, setLogPage] = useState(1);
  const [serialStatus, setSerialStatus] = useState<SerialFilter>('all');

  async function handleDelete() {
    if (!await confirmDialog(`"${product.name}" 제품을 삭제하시겠습니까?\n관련 재고·시리얼·LOT 데이터도 함께 삭제됩니다.`)) return;
    startTransition(async () => {
      const result = await deleteProduct(product.id);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success('제품이 삭제되었습니다');
        router.push('/products');
      }
    });
  }

  async function handleUpdate(formData: FormData) {
    const result = await updateProduct(product.id, formData);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success('저장되었습니다');
      setEditOpen(false);
      router.refresh();
    }
  }

  const term = logSearch.trim().toLowerCase();
  const filteredLogs = (product.inventory_logs ?? []).filter((log) => (
    !term || (log.memo ?? '').toLowerCase().includes(term) || (log.type === 'in' ? '입고' : '출고').includes(term)
  ));
  const pagedLogs = filteredLogs.slice((logPage - 1) * LOG_PAGE_SIZE, logPage * LOG_PAGE_SIZE);

  const specs = [
    { label: '바코드', value: product.barcode },
    {
      label: '카테고리',
      value: product.categories
        ? <Link href={`/products?category=${product.categories.id}`} className="text-blue-700 hover:underline">{product.categories.name}</Link>
        : '미분류',
    },
    { label: '규격', value: formatProductSize(product) },
    { label: '무게', value: product.weight_kg != null && `${product.weight_kg}kg` },
    { label: '등록일', value: dayjs(product.created_at).format('YYYY.MM.DD') },
  ];

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref="/products"
        backLabel="제품 관리"
        title={product.name}
        badges={
          <Badge variant={product.is_visible_default ? 'success' : 'secondary'}>
            {product.is_visible_default ? '포털 노출' : '포털 숨김'}
          </Badge>
        }
      >
        <ShareToChat entityType="product" entityId={product.id} label={product.name} />
        <Button variant="outline" className="h-11 text-red-700 hover:bg-red-50 hover:text-red-700 sm:h-9" onClick={handleDelete} disabled={isPending}>
          <Trash2 size={15} /> 삭제
        </Button>
        <Button variant="outline" className="h-11 sm:h-9" onClick={() => setBarcodeOpen(true)}>
          <Barcode size={16} /> 바코드
        </Button>
        <Button className="h-11 sm:h-9" onClick={() => setEditOpen(true)}>
          <Pencil size={15} /> 수정
        </Button>
      </DetailHeader>

      <HeroPanel
        label="현재고"
        headline={`${product.base_stock.toLocaleString()}개`}
        note={product.base_stock === 0 ? '재고가 없습니다' : undefined}
      >
        <div className="lg:text-right">
          <p className="text-sm text-blue-200">기본단가</p>
          <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">{formatMoney(product.base_price)}</p>
        </div>
      </HeroPanel>

      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Panel title="제품 정보" className="self-start">
          {product.image_url && (
            // eslint-disable-next-line @next/next/no-img-element -- 주소가 정해지지 않은 외부 이미지
            <img src={product.image_url} alt={product.name} className="mb-5 max-h-56 w-full rounded-xl bg-gray-50 object-contain p-3" />
          )}
          <InfoRows rows={specs} />
          {product.description && (
            <p className="mt-4 border-t border-gray-100 pt-4 text-sm leading-relaxed break-keep whitespace-pre-wrap text-gray-700">{product.description}</p>
          )}
        </Panel>

        <Panel
          title="입출고 이력"
          caption={`${filteredLogs.length.toLocaleString()}건`}
          flush
          className="self-start"
          action={
            <SearchInput
              value={logSearch}
              onChange={(value) => { setLogSearch(value); setLogPage(1); }}
              placeholder="비고 검색"
              className="w-full sm:w-52"
            />
          }
        >
          <StockLogTable logs={pagedLogs} emptyMessage={logSearch ? '검색 결과가 없습니다' : '입출고 이력이 없습니다'} />
          <Pager page={logPage} totalPages={Math.ceil(filteredLogs.length / LOG_PAGE_SIZE)} onChange={setLogPage} />
        </Panel>
      </div>

      <SerialTable
        productId={product.id}
        productName={product.name}
        productBarcode={product.barcode}
        status={serialStatus}
        onStatusChange={setSerialStatus}
      />

      <Panel>
        <RecordThread entityType="product" entityId={product.id} entityLabel={product.name} />
      </Panel>

      <ModalBase open={editOpen} onClose={() => setEditOpen(false)} title="제품 수정" maxWidth="sm:max-w-lg">
        <ProductForm product={product} categories={categories} onSubmit={handleUpdate} />
      </ModalBase>

      {barcodeOpen && <BarcodeModal product={product} onClose={() => setBarcodeOpen(false)} />}
    </div>
  );
}
