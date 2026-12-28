import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import ApproveConnection from '@/components/connect/ApproveConnection';
import ApprovePayment from '@/components/connect/ApprovePayment';

/** The question an app sent the person here with: may it connect, or may it make this payment. */
export default function AccountConnection() {
  const { walletAddress } = useAuth();
  const [query] = useSearchParams();
  const requestId = query.get('authorization'), paymentId = query.get('payment'), who = walletAddress || 'signed-out';
  if (requestId) return <ApproveConnection key={`${who}:${requestId}`} requestId={requestId} />;
  if (paymentId) return <ApprovePayment key={`${who}:${paymentId}`} paymentId={paymentId} />;
  return null;
}
