/** Who takes the money: indexx Pay where the API has its key (test today), otherwise Stripe. */
export type CheckoutProvider = 'indexx_pay' | 'stripe';

export function providerName(p: CheckoutProvider | undefined): string {
  return p === 'indexx_pay' ? 'indexx Pay' : 'Stripe';
}

/** The ways indexx Pay takes a payment, for the line under the pay buttons. */
export const INDEXX_PAY_SUPPORTS =
  'indexx Pay supports Card, Apple Pay, Google Pay, PayPal, Venmo, bank (ACH), Zelle or wire.';

/** indexx Pay's mark, for the pay button and the "Paid securely" lines. */
export function IndexxPayMark({ size = 16 }: { size?: number }) {
  return (
    // A small local PNG; next/image adds nothing here.
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/indexx-pay-icon.png" alt="" width={size} height={size} className="ip-mark" />
  );
}
