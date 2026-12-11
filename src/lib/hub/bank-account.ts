/** Коя банкова сметка да се прати на госта за капарото: основната или втората, според имота. */

export type DepositAccountKey = 'main' | 'alt'

export interface TenantAccounts {
  business_name: string
  bank_iban: string | null
  bank_name: string | null
  company_name: string | null
  alt_bank_iban?: string | null
  alt_bank_name?: string | null
  alt_company_name?: string | null
}

export interface DepositAccount { iban: string; bankName: string; company: string }

const clean = (v: string | null | undefined): string => (v ?? '').trim()

export function depositAccountKey(v: unknown): DepositAccountKey {
  return v === 'alt' ? 'alt' : 'main'
}

/**
 * Сметката за имота. Липсващ IBAN не се подменя тихо с другата сметка (парите
 * ще отидат при грешната фирма): връща се напомняне да се попълни.
 */
export function pickDepositAccount(t: TenantAccounts, key: DepositAccountKey): DepositAccount {
  if (key === 'alt') {
    return {
      iban: clean(t.alt_bank_iban) || '(добави втората сметка в профила)',
      bankName: clean(t.alt_bank_name),
      company: clean(t.alt_company_name) || clean(t.company_name) || t.business_name,
    }
  }
  return {
    iban: clean(t.bank_iban) || '(добави IBAN в профила)',
    bankName: clean(t.bank_name),
    company: clean(t.company_name) || t.business_name,
  }
}
