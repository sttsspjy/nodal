import { describe, expect, it } from 'vitest';
import { format, formatClock, formatDuration, formatHz, formatInt, formatRate } from '../../src/game';

describe('format', () => {
  it('formats the documented examples', () => {
    expect(format(0)).toBe('0');
    expect(format(0.5)).toBe('0.5');
    expect(format(12.34)).toBe('12.3');
    expect(format(1234)).toBe('1,234');
    expect(format(12345)).toBe('12.3K');
    expect(format(4.56e6)).toBe('4.56M');
    expect(format(1e9)).toBe('1B');
    expect(format(999.9e3)).toBe('1M'); // rounding carries into the next suffix
    expect(format(1.23e33)).toBe('1.23Dc');
    expect(format(1.23e45)).toBe('1.23e45');
    expect(format(-12345)).toBe('-12.3K');
    expect(format(NaN)).toBe('0');
    expect(format(Infinity)).toBe('∞');
    expect(formatInt(9.99)).toBe('9');
    expect(formatRate(1500)).toBe('1,500/s');
  });

  it('formats durations and clocks', () => {
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(200)).toBe('3m 20s');
    expect(formatDuration(3900)).toBe('1h 05m');
    expect(formatDuration(2 * 86400 + 3 * 3600)).toBe('2d 3h');
    expect(formatDuration(-1)).toBe('—');
    expect(formatClock(249)).toBe('4:09');
    expect(formatClock(3909)).toBe('1:05:09');
  });

  it('formats frequencies', () => {
    expect(formatHz(440)).toBe('440 Hz');
    expect(formatHz(261.63)).toBe('262 Hz');
    expect(formatHz(0.0033)).toBe('3.3 mHz');
    expect(formatHz(0)).toBe('—');
    expect(formatHz(1.6e-15)).toBe('1.6e-15 Hz');
  });
});
