import { Navigate } from 'react-router-dom';

/** Existing creation links open the same prompt as the Arcade. */
export default function BuilderPage() {
  return <Navigate to="/build?compose=request" replace />;
}
