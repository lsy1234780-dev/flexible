import { cn } from '@/lib/utils';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

/** 보여줄 내용이 없을 때. 다음에 할 수 있는 일을 description이나 action으로 알려준다. */
export default function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <p className="text-sm font-medium text-gray-700">{title}</p>
      {description && <p className="mt-1 text-[13px] break-keep text-gray-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
