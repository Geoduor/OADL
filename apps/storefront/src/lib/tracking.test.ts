import { describe, expect, it } from 'vitest';
import { copy } from './copy';
import {
  isTrackingToken,
  statusMessage,
  trackingPath,
  trackingStep,
} from './tracking';

describe('isTrackingToken', () => {
  it('accepts 22 URL-safe characters only', () => {
    expect(isTrackingToken('abcDEF012_-abcDEF012_-')).toBe(true);
    expect(isTrackingToken('short')).toBe(false);
    expect(isTrackingToken('OADL-261202-0001')).toBe(false);
    expect(isTrackingToken(`${'a'.repeat(21)}/`)).toBe(false);
    expect(isTrackingToken(undefined)).toBe(false);
    expect(isTrackingToken(['a'.repeat(22)])).toBe(false);
  });
});

describe('statusMessage', () => {
  it('has a plain sentence for every order status', () => {
    for (const status of [
      'PLACED',
      'CONFIRMED',
      'ASSIGNED',
      'DISPATCHED',
      'DELIVERED',
      'UNRESPONSIVE',
      'RESCHEDULED',
      'CANCELLED',
    ]) {
      expect(statusMessage(status)).not.toBe(copy.trackStatusUnknown);
    }
  });

  it('never shows an unknown code', () => {
    expect(statusMessage('SOMETHING_NEW')).toBe(copy.trackStatusUnknown);
  });
});

describe('trackingPath', () => {
  it('builds the page address', () => {
    expect(trackingPath('abc')).toBe('/track/abc');
  });
});

describe('trackingStep', () => {
  it('places each status on the four steps, or off them', () => {
    expect(trackingStep('PLACED')).toBe(0);
    expect(trackingStep('CONFIRMED')).toBe(1);
    expect(trackingStep('ASSIGNED')).toBe(1);
    expect(trackingStep('DISPATCHED')).toBe(2);
    expect(trackingStep('DELIVERED')).toBe(3);
    expect(trackingStep('UNRESPONSIVE')).toBeNull();
    expect(trackingStep('RESCHEDULED')).toBeNull();
    expect(trackingStep('CANCELLED')).toBeNull();
  });
});
