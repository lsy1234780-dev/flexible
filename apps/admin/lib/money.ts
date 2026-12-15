const SYMBOLS: Record<string, string> = { USD: '$', CNY: 'CN¥', EUR: '€', JPY: 'JP¥' };

/** 원화는 '1,234원', 외화는 '$1,234'. 음수는 앞에 -를 붙인다. */
export function formatMoney(amount: number, currency: string | null = 'KRW'): string {
  const sign = amount < 0 ? '-' : '';
  const value = Math.abs(amount).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  if (!currency || currency === 'KRW') return `${sign}${value}원`;
  return `${sign}${SYMBOLS[currency] ?? `${currency} `}${value}`;
}
