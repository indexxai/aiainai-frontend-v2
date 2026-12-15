/** Who takes the money: indexx Pay where the API has its key (test today), otherwise Stripe. */
export type CheckoutProvider = 'indexx_pay' | 'stripe';

export function providerName(p: CheckoutProvider | undefined): string {
  return p === 'indexx_pay' ? 'indexx Pay' : 'Stripe';
}

/** The ways indexx Pay takes a payment, for the line under the pay buttons. */
export const INDEXX_PAY_SUPPORTS =
  'indexx Pay supports Card, Apple Pay, Google Pay, PayPal, bank (ACH), Zelle, wire or USDT.';
