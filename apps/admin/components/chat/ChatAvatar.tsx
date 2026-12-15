import { cn } from '@/lib/utils';

interface ChatAvatarProps {
  name: string;
  size?: 'sm' | 'md';
  /** 접속 중이면 초록 점 */
  online?: boolean;
  className?: string;
}

/** 이름 첫 글자로 만드는 동그란 얼굴. */
export default function ChatAvatar({ name, size = 'md', online = false, className }: ChatAvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative flex flex-shrink-0 items-center justify-center rounded-full bg-[#dfe7f5] font-semibold text-[#17305f]',
        size === 'sm' ? 'h-6 w-6 text-xs' : 'h-9 w-9 text-sm',
        className,
      )}
    >
      {name.slice(0, 1)}
      {online && <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />}
    </span>
  );
}
