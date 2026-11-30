import { translateCopy as _translateCopy } from '@/i18n/copy';

export function rejectCardPayment(): never {
  throw new Error(_translateCopy("copy.79c5fb479405", { defaultValue: "Stripe has blocked this payment" }));
}
