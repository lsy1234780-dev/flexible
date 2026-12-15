'use client';

import { useState, useMemo, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { type ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createCompany, updateCompanyStatus } from '@/actions/companies';
import dayjs from 'dayjs';
import type { Company } from '@/types/database';
import { Segmented } from '@/components/ui/segmented';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import SearchInput from '@/components/SearchInput';
import { COMPANY_STATUSES, COMPANY_STATUS_LABEL, COMPANY_STATUS_VARIANT, type CompanyStatus } from './companyStatus';

interface Props { companies: Company[]; }

type RoleFilter = 'all' | 'supplier' | 'customer';

function roleLabel(company: Company): string {
  const roles = [company.is_supplier && '공급처', company.is_customer && '고객사'].filter(Boolean);
  return roles.length > 0 ? roles.join(', ') : '미지정';
}

export default function CompaniesClient({ companies }: Props) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CompanyStatus | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const filteredCompanies = useMemo(() => {
    let result = companies;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter((c) => c.name.toLowerCase().includes(q));
    }
    if (statusFilter) {
      result = result.filter((c) => c.status === statusFilter);
    }
    if (roleFilter === 'supplier') {
      result = result.filter((c) => c.is_supplier);
    }
    if (roleFilter === 'customer') {
      result = result.filter((c) => c.is_customer);
    }
    return result;
  }, [companies, search, statusFilter, roleFilter]);

  function handleStatusChange(id: string, status: Company['status']) {
    startTransition(async () => {
      const result = await updateCompanyStatus(id, status);
      if (result.error) toast.error(result.error);
      else { toast.success('상태가 변경되었습니다'); router.refresh(); }
    });
  }

  function renderStatusSelect(company: Company) {
    return (
      <div className="flex shrink-0 justify-end" onClick={(e) => e.stopPropagation()}>
        <Select
          value={company.status}
          onValueChange={(v) => handleStatusChange(company.id, v as CompanyStatus)}
          disabled={isPending}
        >
          <SelectTrigger aria-label={`${company.name} 상태 변경`} className="!h-11 w-28 text-[13px] md:!h-8"><SelectValue /></SelectTrigger>
          <SelectContent>
            {COMPANY_STATUSES.map((s) => <SelectItem key={s} value={s}>{COMPANY_STATUS_LABEL[s]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    );
  }

  const columns: ColumnDef<Company, unknown>[] = [
    {
      accessorKey: 'name',
      header: '거래처',
      cell: ({ row }) => <span className="font-medium text-gray-900">{row.original.name}</span>,
    },
    { id: 'roles', header: '구분', cell: ({ row }) => <span className="text-gray-600">{roleLabel(row.original)}</span> },
    {
      id: 'contact',
      header: '담당자',
      cell: ({ row }) => (
        <span className="text-gray-600">
          {[row.original.contact_name, row.original.contact_phone].filter(Boolean).join(', ') || '-'}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: '상태',
      cell: ({ row }) => (
        <Badge variant={COMPANY_STATUS_VARIANT[row.original.status]}>{COMPANY_STATUS_LABEL[row.original.status]}</Badge>
      ),
    },
    {
      accessorKey: 'created_at',
      header: '등록일',
      cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.created_at).format('YYYY.MM.DD')}</span>,
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">상태 변경</span>,
      enableSorting: false,
      cell: ({ row }) => renderStatusSelect(row.original),
    },
  ];

  const pendingCount = companies.filter((c) => c.status === 'pending').length;

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const result = await createCompany(formData);
    if (result.error) { toast.error(result.error); return; }
    toast.success('거래처가 등록되었습니다');
    setCreateOpen(false);
    router.refresh();
  }

  const emptyMessage = search || statusFilter || roleFilter !== 'all'
    ? '조건에 맞는 거래처가 없습니다'
    : '등록된 거래처가 없습니다';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">거래처 관리</h1>
        <Button className="h-11 sm:h-9" onClick={() => setCreateOpen(true)}>
          <Plus size={16} /> 거래처 등록
        </Button>
      </div>

      <HeroPanel
        label="등록된 거래처"
        headline={`${companies.length}곳`}
        note={pendingCount > 0 ? `${pendingCount}곳이 가입 승인을 기다립니다` : '승인을 기다리는 곳은 없습니다'}
      >
        <HeroCounts
          label="거래처 상태"
          value={statusFilter}
          onSelect={(status) => setStatusFilter(status === statusFilter ? null : status)}
          items={COMPANY_STATUSES.map((key) => ({ key, label: COMPANY_STATUS_LABEL[key], count: companies.filter((c) => c.status === key).length }))}
        />
      </HeroPanel>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="거래처 이름 검색" className="sm:flex-1" />
        <div className="flex items-center gap-2">
          {statusFilter && (
            <Button variant="ghost" className="h-11 shrink-0 text-blue-700 sm:h-9" onClick={() => setStatusFilter(null)}>전체 보기</Button>
          )}
          <Segmented
            label="거래처 구분"
            value={roleFilter}
            onChange={setRoleFilter}
            options={[['all', '전체'], ['customer', '고객사'], ['supplier', '공급처']]}
            className="flex-1 sm:flex-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <DataTable
          columns={columns}
          data={filteredCompanies}
          onRowClick={(c) => router.push(`/companies/${c.id}`)}
          emptyMessage={emptyMessage}
          renderCard={(company) => (
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="flex items-center gap-2">
                  <span className="truncate font-medium text-gray-900">{company.name}</span>
                  <Badge variant={COMPANY_STATUS_VARIANT[company.status]}>{COMPANY_STATUS_LABEL[company.status]}</Badge>
                </span>
                <span className="mt-1 block truncate text-[13px] text-gray-500">
                  {roleLabel(company)}{company.contact_name && `, 담당 ${company.contact_name}`}
                </span>
              </span>
              {renderStatusSelect(company)}
            </div>
          )}
        />
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>거래처 등록</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="name">거래처 이름</Label>
              <Input id="name" name="name" placeholder="예) AA유통" required />
            </div>
            <div className="space-y-1.5">
              <Label>구분</Label>
              <div className="flex gap-4 pt-1">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="is_supplier" value="true" className="rounded" />
                  공급처
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="is_customer" value="true" defaultChecked className="rounded" />
                  고객사
                </label>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>초기 상태</Label>
              <Select name="status" defaultValue="pending">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">승인대기</SelectItem>
                  <SelectItem value="active">활성</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" className="w-full">등록</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
