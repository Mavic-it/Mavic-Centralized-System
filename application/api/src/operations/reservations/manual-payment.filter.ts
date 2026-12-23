import {
  Catch,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { Response } from 'express';

/** Do not let database diagnostics print private proof bytes or receiving-account values. */
@Catch(QueryFailedError)
export class PaymentPersistenceFilter implements ExceptionFilter {
  private readonly logger = new Logger(PaymentPersistenceFilter.name);
  catch(error: QueryFailedError, host: ArgumentsHost) {
    const code = 'code' in error ? String(error.code) : 'UNKNOWN';
    const driverError =
      error.driverError && typeof error.driverError === 'object'
        ? (error.driverError as unknown as Record<string, unknown>)
        : {};
    const context = ['schema', 'table', 'column', 'constraint']
      .flatMap((key) => {
        const value = driverError[key];
        return typeof value === 'string' && /^[a-zA-Z0-9_.-]{1,128}$/.test(value)
          ? [`${key}=${value}`]
          : [];
      })
      .join(' ');
    this.logger.warn(
      `Payment persistence failure (${code})${context ? ` ${context}` : ''}; sensitive diagnostics suppressed.`,
    );
    const conflict = code === '23505';
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(conflict ? 409 : 503)
      .json({
        message: conflict
          ? 'This transaction or configuration conflicts with an existing record. Refresh and retry.'
          : 'The payment service is temporarily unavailable. Please retry or contact the branch.',
      });
  }
}
