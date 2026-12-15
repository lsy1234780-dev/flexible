import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface FieldProps {
  label: string;
  /** 입력칸의 id. 이름을 누르면 그 칸으로 간다 */
  htmlFor?: string;
  optional?: boolean;
  children: React.ReactNode;
  className?: string;
}

/** 입력 창의 이름과 칸 한 묶음. */
export default function Field({ label, htmlFor, optional = false, children, className }: FieldProps) {
  return (
    <div className={cn('min-w-0 space-y-1.5', className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {optional && <span className="font-normal text-gray-500">선택</span>}
      </Label>
      {children}
    </div>
  );
}
