import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import ApproveConnection from '@/components/connect/ApproveConnection';
import ApprovePayment from '@/components/connect/ApprovePayment';
import LinkedApps from '@/components/connect/LinkedApps';

/** The question an app sent the person here with, or the list of apps they have linked. */
export default function AccountConnection() {
  const { walletAddress } = useAuth();
  const [query] = useSearchParams();
  const requestId = query.get('authorization'), paymentId = query.get('payment'), who = walletAddress || 'signed-out';
  if (requestId) return <ApproveConnection key={`${who}:${requestId}`} requestId={requestId} />;
  if (paymentId) return <ApprovePayment key={`${who}:${paymentId}`} paymentId={paymentId} />;
  return <LinkedApps key={who} />;
}
