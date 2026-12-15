import { getExpenseCategories, getExpenseManagers, getFinanceClaims, isExpenseManagerAction } from '@/actions/expenses';
import { getWorkspaceMembers } from '@/actions/chat';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import FinanceClient from './FinanceClient';

export const dynamic = 'force-dynamic';

export default async function FinancePage() {
  const isManager = await isExpenseManagerAction();
  if (!isManager) {
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">정산 관리</h1>
        <Panel>
          <EmptyState title="재무 담당자만 볼 수 있습니다" description="워크스페이스 소유자나 다른 재무 담당자에게 권한을 요청하세요" />
        </Panel>
      </div>
    );
  }

  const [finance, categories, managers, members] = await Promise.all([
    getFinanceClaims(),
    getExpenseCategories(),
    getExpenseManagers(),
    getWorkspaceMembers(),
  ]);

  return <FinanceClient finance={finance} categories={categories} managers={managers} members={members} />;
}
