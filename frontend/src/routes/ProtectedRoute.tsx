/**
 * Protected Route - Auth Guard
 */

import { Navigate } from 'react-router-dom';
import { getUserRole, isAuthenticated } from '../utils/auth';
import type { UserRole } from '../types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const auth = isAuthenticated();

  if (!auth) {
    return <Navigate to="/login" replace />;
  }

  // If role checking is needed, check user role
  if (allowedRoles && allowedRoles.length > 0) {
    const role = getUserRole();
    if (!role || !allowedRoles.includes(role)) {
      return <Navigate to="/app/dashboard" replace />;
    }
  }

  return <>{children}</>;
}
