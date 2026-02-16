/**
 * HR Route - Role Guard for ADMIN only
 */

import { Navigate } from 'react-router-dom';
import { isAdmin, isAuthenticated } from '../utils/auth';

interface HRRouteProps {
  children: React.ReactNode;
}

export function HRRoute({ children }: HRRouteProps) {
  const auth = isAuthenticated();

  if (!auth) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin()) {
    return <Navigate to="/app/dashboard" replace />;
  }

  return <>{children}</>;
}

