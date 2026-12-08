import { z } from 'zod'

export const MAX_MONEY = 1_000_000

/** Сума в евро: крайно число, 0..1 000 000, най-много 2 знака след запетаята. */
export const money = z
  .number()
  .finite()
  .min(0)
  .max(MAX_MONEY)
  .refine(n => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, 'Най-много 2 знака след запетаята')

export const moneyOptional = money.optional()
export const moneyNullable = money.nullable().optional()
