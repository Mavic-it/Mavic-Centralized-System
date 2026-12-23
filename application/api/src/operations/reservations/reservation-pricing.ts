import { BadRequestException } from '@nestjs/common';

export type ReservationPricing = {
  pricing_model?: unknown;
  hourly_rate?: unknown;
  package_price?: unknown;
  included_duration_minutes?: unknown;
  extension_interval_minutes?: unknown;
  extension_price?: unknown;
  max_extension_minutes?: unknown;
  extensions_allowed?: unknown;
};

export type ReservationPrice = {
  pricingModel: 'HOURLY' | 'PACKAGE';
  durationMinutes: number;
  includedDurationMinutes: number;
  extensionDurationMinutes: number;
  baseAmount: number;
  extensionAmount: number;
  totalAmount: number;
};

const cents = (value: unknown) => Math.round(Number(value ?? 0) * 100);
const currency = (minor: number) => minor / 100;

/** Calculate authoritative PHP pricing using integer centavos throughout. */
export function calculateReservationPrice(
  config: ReservationPricing,
  durationMinutes: number,
): ReservationPrice {
  const pricingModel = config.pricing_model === 'PACKAGE' ? 'PACKAGE' : 'HOURLY';
  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0)
    throw new BadRequestException('Reservation duration must be a positive number of minutes.');

  if (pricingModel === 'HOURLY') {
    const total = Math.round(cents(config.hourly_rate) * durationMinutes / 60);
    return {
      pricingModel,
      durationMinutes,
      includedDurationMinutes: 0,
      extensionDurationMinutes: 0,
      baseAmount: currency(total),
      extensionAmount: 0,
      totalAmount: currency(total),
    };
  }

  const includedDurationMinutes = Number(config.included_duration_minutes ?? 0);
  const interval = Number(config.extension_interval_minutes ?? 0);
  const maxExtension = Number(config.max_extension_minutes ?? 0);
  const extensionDurationMinutes = Math.max(0, durationMinutes - includedDurationMinutes);
  const extensionAllowed = config.extensions_allowed === true;
  if (!Number.isInteger(includedDurationMinutes) || includedDurationMinutes <= 0 ||
      !Number.isInteger(interval) || interval <= 0 ||
      !Number.isInteger(maxExtension) || maxExtension < 0)
    throw new BadRequestException('Package pricing configuration is invalid.');
  if (extensionDurationMinutes > 0 &&
      (!extensionAllowed || extensionDurationMinutes > maxExtension))
    throw new BadRequestException('Reservation duration exceeds this package limit.');

  const base = cents(config.package_price);
  const extensionUnits = extensionDurationMinutes === 0 ? 0 : Math.ceil(extensionDurationMinutes / interval);
  const extension = extensionUnits * cents(config.extension_price);
  return {
    pricingModel,
    durationMinutes,
    includedDurationMinutes,
    extensionDurationMinutes,
    baseAmount: currency(base),
    extensionAmount: currency(extension),
    totalAmount: currency(base + extension),
  };
}

