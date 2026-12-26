import { describe, expect, it } from 'vitest';
import { formatTime } from '../src/app/time';

describe('formatTime', () => {
  it('shows minutes and seconds, then hours from an hour', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(59_999)).toBe('0:59');
    expect(formatTime(61_000)).toBe('1:01');
    expect(formatTime(3_599_000)).toBe('59:59');
    expect(formatTime(3_600_000)).toBe('1:00:00');
    expect(formatTime(37_230_000)).toBe('10:20:30');
  });
});
