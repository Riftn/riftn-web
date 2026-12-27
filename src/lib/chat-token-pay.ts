import { newAppTokenKey, tipWithAppTokens } from '@/lib/api/dehub/app-tokens';

/**
 * Paying the other person in a private chat from the in-app balance: a tip, a
 * paid message, or opening a locked photo. The receipt goes to the chat API
 * wherever a transaction hash used to.
 *
 * `ref` names the one thing being bought. Until `settleChatPayment(ref)`, a
 * second try with the same ref finishes the same payment instead of making
 * another: the request key is reused while the outcome is unknown, and the
 * receipt is reused once paid.
 */
const open = new Map<string, { key: string; receipt?: string; balance?: string }>();

/** Whether the server itself turned the request down, so nothing was taken. */
export function refused(err: any): boolean {
  if (err?.name === 'PaymentRequiredError' || err?.name === 'AuthenticationError') return true;
  const status = Number(err?.httpStatus ?? err?.status);
  return status >= 400 && status < 500;
}

const amountText = (amount: number) => amount.toFixed(6).replace(/\.?0+$/, '');

export async function payInChat(input: { ref: string; to: string; amount: number }): Promise<{ receipt: string; balance?: string }> {
  const held = open.get(input.ref) ?? { key: newAppTokenKey() };
  open.set(input.ref, held);
  if (held.receipt) return { receipt: held.receipt, balance: held.balance };
  try {
    const paid = await tipWithAppTokens({ to: input.to, amount: amountText(input.amount), key: held.key });
    held.receipt = paid.receipt;
    held.balance = paid.balance;
    return { receipt: paid.receipt, balance: paid.balance };
  } catch (err) {
    if (refused(err)) open.delete(input.ref);
    throw err;
  }
}

/** The thing was delivered (or can't be): the next payment is a new one. */
export function settleChatPayment(ref: string) {
  open.delete(ref);
}
