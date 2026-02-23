/**
 * IT Staff Route - Role Guard for IT Staff (is_it_staff=True) or ADMIN
 *
 * Used for user provisioning workflow where IT staff can create users
 * pending HR approval, while HR admins can create active users directly.
 */

import { Navigate } from 'react-router-dom';
import { isAuthenticated, isITStaffOrAdmin } from '../utils/auth';

interface ITStaffRouteProps {
  children: React.ReactNode;
}

export function ITStaffRoute({ children }: ITStaffRouteProps) {
  const auth = isAuthenticated();

  if (!auth) {
    return <Navigate to="/login" replace />;
  }

  if (!isITStaffOrAdmin()) {
    return <Navigate to="/app/dashboard" replace />;
  }

  return <>{children}</>;
}
