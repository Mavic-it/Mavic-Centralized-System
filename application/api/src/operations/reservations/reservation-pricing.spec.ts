import { describe, expect, it } from 'vitest';
import { calculateReservationPrice } from './reservation-pricing.js';

const packagePrice = {
  pricing_model: 'PACKAGE',
  package_price: '300.00',
  included_duration_minutes: 240,
  extension_interval_minutes: 30,
  extension_price: '50.00',
  max_extension_minutes: 240,
  extensions_allowed: true,
};

describe('reservation pricing', () => {
  it.each([[60, 300], [180, 300], [240, 300], [270, 350], [300, 400], [360, 500]])(
    'prices a %i minute package reservation at PHP %i', (minutes, expected) => {
      expect(calculateReservationPrice(packagePrice, minutes).totalAmount).toBe(expected);
    },
  );

  it('uses configured hourly rates and rounds to centavos', () => {
    expect(calculateReservationPrice({ pricing_model: 'HOURLY', hourly_rate: '1000.00' }, 90)).toMatchObject({
      baseAmount: 1500,
      extensionAmount: 0,
      totalAmount: 1500,
    });
    expect(calculateReservationPrice({ hourly_rate: '99.99' }, 30).totalAmount).toBe(50);
  });

  it('rejects extensions when disabled or beyond the configured maximum', () => {
    expect(() => calculateReservationPrice({ ...packagePrice, extensions_allowed: false }, 270)).toThrow(/package limit/);
    expect(() => calculateReservationPrice(packagePrice, 481)).toThrow(/package limit/);
  });
});
