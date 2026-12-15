import { create } from 'zustand';

export interface ConfirmOptions {
  /** 지정하면 message 전체가 설명으로 내려간다. 없으면 message의 첫 줄이 제목이 된다 */
  title?: string;
  confirmLabel?: string;
  /** 되돌리기 어려운 작업 — 확인 버튼이 빨강, 기본 포커스는 닫기 */
  danger?: boolean;
}

export interface ConfirmRequest {
  title: string;
  description: string;
  confirmLabel: string;
  danger: boolean;
}

interface ConfirmState {
  open: boolean;
  request: ConfirmRequest | null;
  settle: (confirmed: boolean) => void;
}

const DANGER_PATTERN = /삭제|초기화|회수하|취소하|반려하/;
const ACTION_PATTERN = /((?:\S+ )?처리|\S+)하시겠습니까/;

let pending: ((confirmed: boolean) => void) | null = null;

export const useConfirmDialog = create<ConfirmState>((set) => ({
  open: false,
  request: null,
  settle: (confirmed) => {
    pending?.(confirmed);
    pending = null;
    // request는 남겨둔다 — 닫히는 동안 글자가 먼저 사라지지 않게
    set({ open: false });
  },
}));

export function buildConfirmRequest(message: string, options: ConfirmOptions = {}): ConfirmRequest {
  const [firstLine, ...rest] = message.split('\n');
  return {
    title: options.title ?? firstLine,
    description: (options.title ? message : rest.join('\n')).trim(),
    confirmLabel: options.confirmLabel ?? message.match(ACTION_PATTERN)?.[1] ?? '확인',
    danger: options.danger ?? DANGER_PATTERN.test(message),
  };
}

/** 브라우저 confirm() 대체. 반드시 await 해야 한다. */
export function confirmDialog(message: string, options?: ConfirmOptions): Promise<boolean> {
  pending?.(false);
  return new Promise((resolve) => {
    pending = resolve;
    useConfirmDialog.setState({ open: true, request: buildConfirmRequest(message, options) });
  });
}
