import { describe, expect, it } from 'vitest';
import { buildConfirmRequest, confirmDialog, useConfirmDialog } from './confirmDialog';

describe('buildConfirmRequest', () => {
  it('첫 줄은 제목, 나머지는 설명으로 나눈다', () => {
    const r = buildConfirmRequest("'A' 딜을 삭제하시겠습니까?\n관련 활동도 함께 삭제됩니다.");
    expect(r).toEqual({
      title: "'A' 딜을 삭제하시겠습니까?",
      description: '관련 활동도 함께 삭제됩니다.',
      confirmLabel: '삭제',
      danger: true,
    });
  });

  it('일반 확인은 위험 표시를 하지 않는다', () => {
    expect(buildConfirmRequest('퇴근 처리하시겠습니까? (필요하면 재출근할 수 있습니다)')).toMatchObject({
      confirmLabel: '퇴근 처리',
      danger: false,
    });
  });
});

describe('confirmDialog', () => {
  it('누른 버튼에 따라 true/false를 돌려준다', async () => {
    const yes = confirmDialog('삭제하시겠습니까?');
    useConfirmDialog.getState().settle(true);
    expect(await yes).toBe(true);
    const no = confirmDialog('삭제하시겠습니까?');
    useConfirmDialog.getState().settle(false);
    expect(await no).toBe(false);
  });

  it('새 확인창이 뜨면 이전 확인은 취소로 끝난다', async () => {
    const first = confirmDialog('삭제하시겠습니까?');
    confirmDialog('확정하시겠습니까?');
    expect(await first).toBe(false);
  });
});
