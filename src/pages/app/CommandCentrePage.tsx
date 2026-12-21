import { Navigate } from 'react-router-dom';

// The Command page was retired: its earnings comparison lives on Earnings >
// Compare, engagement and totals on Earnings > Audience, and recent
// transactions and subscriptions on the Wallet page. Old links land here.
export default function CommandCentrePage() {
  return <Navigate to="/app/earnings?tab=compare" replace />;
}
