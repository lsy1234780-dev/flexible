interface InfoRowsProps {
  rows: readonly { label: string; value: React.ReactNode }[];
}

/** 이름-값 목록. 값이 비어 있으면 '-'로 보인다. */
export default function InfoRows({ rows }: InfoRowsProps) {
  return (
    <dl className="space-y-2.5 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="flex gap-3">
          <dt className="w-16 flex-shrink-0 text-[13px] leading-5 text-gray-500">{row.label}</dt>
          <dd className="min-w-0 flex-1 break-words text-gray-900">{row.value || <span className="text-gray-400">-</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
