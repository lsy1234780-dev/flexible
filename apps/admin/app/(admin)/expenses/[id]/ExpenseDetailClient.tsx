'use client';

// 결재 요청은 draft→pending 전환과 approvals 생성을 묶어서(requestClaimApproval) 처리하므로
// 범용 ApprovalPanel 대신 이 화면에서 직접 다룬다 (결정 처리는 decideApproval 그대로 재사용).

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { FileDown, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import DetailHeader from '@/components/DetailHeader';
import HeroPanel from '@/components/HeroPanel';
import InfoRows from '@/components/InfoRows';
import NoteDialog from '@/components/NoteDialog';
import Panel from '@/components/Panel';
import RecordThread from '@/components/RecordThread';
import StepTrack from '@/components/StepTrack';
import { decideApproval, type Approval } from '@/actions/approvals';
import type { WorkspaceMember } from '@/actions/chat';
import { cancelClaim, deleteDraftClaim, type ExpenseCategory, type ExpenseClaim, type ExpenseClaimItem } from '@/actions/expenses';
import { confirmDialog } from '@/lib/confirmDialog';
import { formatMoney } from '@/lib/money';
import ExpenseBadge from '../ExpenseBadge';
import { getConfirmDaysLeft } from '../expenseStatus';
import ReceiptActions from '../ReceiptActions';
import ItemsPanel from './ItemsPanel';
import RequestApprovalDialog from './RequestApprovalDialog';

interface Props {
  claim: ExpenseClaim;
  items: ExpenseClaimItem[];
  categories: ExpenseCategory[];
  approval: Approval | null;
  members: WorkspaceMember[];
  myId: string | null;
}

const DECISION_LABEL: Record<Approval['status'], string> = { pending: '기다리는 중', approved: '승인', rejected: '반려' };

/** 어디까지 왔는지. 마지막 단계까지 끝나면 단계 수와 같은 값을 준다 */
function getStep(claim: ExpenseClaim): number {
  if (claim.status === 'draft') return 0;
  if (claim.status === 'pending') return 1;
  if (claim.claim_kind === 'corporate_card' || claim.settle_status !== 'paid') return 2;
  return claim.confirm_status === 'awaiting' || claim.confirm_status === 'disputed' ? 3 : 4;
}

function getNote(claim: ExpenseClaim): string {
  if (claim.status === 'draft') return '내역을 다 적으면 결재를 요청하세요';
  if (claim.status === 'pending') return '승인자가 확인하고 있습니다';
  if (claim.status === 'rejected') return '반려되었습니다. 사유를 확인해 주세요';
  if (claim.status === 'cancelled') return '취소한 신청입니다';
  if (claim.claim_kind === 'corporate_card') return '승인이 끝났습니다. 환급할 돈은 없습니다';
  if (claim.settle_status !== 'paid') return '승인됐고 입금을 기다리고 있습니다';
  if (claim.confirm_status === 'disputed') return '이의제기를 담당자가 확인하고 있습니다';
  if (claim.confirm_status === 'awaiting') return '이체했습니다. 받았는지 확인해 주세요';
  return '모두 끝났습니다';
}

function confirmText(claim: ExpenseClaim): string | null {
  if (claim.confirm_status === 'confirmed') return claim.confirmed_at ? `${dayjs(claim.confirmed_at).format('YYYY.MM.DD')} 본인 확인` : '본인 확인';
  if (claim.confirm_status === 'auto_closed') return '기한이 지나 확인 없이 마감';
  if (claim.confirm_status === 'disputed') return '이의제기 중';
  if (claim.confirm_status !== 'awaiting') return null;
  const daysLeft = getConfirmDaysLeft(claim);
  return daysLeft === null ? '기다리는 중' : `기다리는 중 (${daysLeft}일 남음)`;
}

export default function ExpenseDetailClient({ claim, items, categories, approval, members, myId }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [requesting, setRequesting] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const isOwner = myId === claim.user_id;
  const canEdit = claim.status === 'draft' && isOwner;
  const isApprover = approval?.status === 'pending' && approval.approver_id === myId;
  const isReimbursement = claim.claim_kind === 'reimbursement';
  const stopped = claim.status === 'rejected' || claim.status === 'cancelled';

  async function handleDelete() {
    if (!await confirmDialog('이 신청을 삭제하시겠습니까?')) return;
    startTransition(async () => {
      const res = await deleteDraftClaim(claim.id);
      if (res?.error) { toast.error(res.error); return; }
      router.push('/expenses');
    });
  }

  async function handleCancel() {
    if (!await confirmDialog('결재 요청을 취소하시겠습니까?')) return;
    startTransition(async () => {
      const res = await cancelClaim(claim.id);
      if (res?.error) { toast.error(res.error); return; }
      router.refresh();
    });
  }

  function decide(decision: 'approved' | 'rejected', note: string) {
    if (!approval) return;
    startTransition(async () => {
      const res = await decideApproval(approval.id, decision, note);
      if (res?.error) { toast.error(res.error); return; }
      toast.success(decision === 'approved' ? '승인했습니다' : '반려했습니다');
      setRejecting(false);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref="/expenses"
        backLabel="내 경비"
        title={claim.title}
        badges={<ExpenseBadge claim={claim} />}
        meta={[claim.user_name, `${dayjs(claim.created_at).format('YYYY.MM.DD')} 작성`, isReimbursement ? '개인 경비' : '법인카드'].filter(Boolean).join(', ')}
      >
        {claim.status !== 'draft' && (
          <Button asChild variant="outline" className="h-11 sm:h-9"><a href={`/api/expenses/${claim.id}/statement`}><FileDown size={16} /> 지급 내역서</a></Button>
        )}
        {claim.status === 'pending' && isOwner && <Button variant="outline" className="h-11 sm:h-9" disabled={isPending} onClick={handleCancel}>신청 취소</Button>}
        {isApprover && (
          <>
            <Button variant="outline" className="h-11 text-red-700 hover:bg-red-50 hover:text-red-700 sm:h-9" disabled={isPending} onClick={() => setRejecting(true)}>반려</Button>
            <Button className="h-11 sm:h-9" disabled={isPending} onClick={() => decide('approved', '')}>승인</Button>
          </>
        )}
        {canEdit && (
          <>
            <Button variant="outline" className="h-11 text-red-700 hover:bg-red-50 hover:text-red-700 sm:h-9" disabled={isPending} onClick={handleDelete}><Trash2 size={16} /> 삭제</Button>
            <Button className="h-11 sm:h-9" disabled={isPending || items.length === 0} onClick={() => setRequesting(true)}>결재 요청</Button>
          </>
        )}
      </DetailHeader>

      <HeroPanel label="합계" headline={formatMoney(Number(claim.total_amount))} note={getNote(claim)}>
        {!stopped && <StepTrack label="경비 진행 단계" steps={isReimbursement ? ['작성', '결재', '입금', '수령 확인'] : ['작성', '결재']} current={getStep(claim)} />}
      </HeroPanel>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <ItemsPanel claim={claim} items={items} categories={categories} editable={canEdit} />
          <Panel><RecordThread entityType="expense" entityId={claim.id} entityLabel={claim.title} /></Panel>
        </div>

        <div className="min-w-0 space-y-5">
          <Panel title="결재">
            {approval ? (
              <InfoRows
                rows={[
                  { label: '승인자', value: approval.approver_name },
                  { label: '결과', value: DECISION_LABEL[approval.status] },
                  ...(approval.note ? [{ label: '요청 메모', value: approval.note }] : []),
                  ...(approval.decision_note ? [{ label: '답변', value: approval.decision_note }] : []),
                ]}
              />
            ) : (
              <p className="text-sm text-gray-500">아직 요청하지 않았습니다</p>
            )}
          </Panel>

          {isReimbursement && claim.status === 'approved' && (
            <Panel title="입금">
              {claim.settle_status === 'paid' ? (
                <div className="space-y-4">
                  <InfoRows
                    rows={[
                      { label: '이체일', value: claim.paid_at && dayjs(claim.paid_at).format('YYYY.MM.DD') },
                      { label: '수령 확인', value: confirmText(claim) },
                      ...(claim.confirm_status === 'disputed' ? [{ label: '이의 내용', value: claim.dispute_note }] : []),
                    ]}
                  />
                  {isOwner && claim.confirm_status === 'awaiting' && <ReceiptActions claimId={claim.id} />}
                </div>
              ) : (
                <p className="text-sm text-gray-500">담당자가 이체하면 여기에 나옵니다</p>
              )}
            </Panel>
          )}
        </div>
      </div>

      {requesting && (
        <RequestApprovalDialog claim={claim} itemCount={items.length} missingReceipts={items.filter((i) => !i.receipt_path).length} members={members} onClose={() => setRequesting(false)} />
      )}
      {rejecting && (
        <NoteDialog title="반려 사유" placeholder="무엇을 고치면 되는지 적어 주세요" submitLabel="반려" destructive pending={isPending} onSubmit={(note) => decide('rejected', note)} onClose={() => setRejecting(false)} />
      )}
    </div>
  );
}
