import { describe, expect, it } from 'vitest';
import { formatMoney } from './money';

describe('formatMoney', () => {
  it('원화는 뒤에 원을 붙인다', () => {
    expect(formatMoney(1234000)).toBe('1,234,000원');
    expect(formatMoney(0, null)).toBe('0원');
  });
  it('외화는 기호를 앞에 붙이고 소수를 살린다', () => {
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.5');
    expect(formatMoney(10, 'GBP')).toBe('GBP 10');
  });
  it('음수는 기호보다 앞에 -가 온다', () => {
    expect(formatMoney(-500, 'USD')).toBe('-$500');
    expect(formatMoney(-500)).toBe('-500원');
  });
});
