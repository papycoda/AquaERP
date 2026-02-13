/**
 * Protected Route - Auth Guard
 */

import { Navigate } from 'react-router-dom';
import { isAuthenticated } from '../utils/auth';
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
    // For now, we'll check at the component level
    // This allows for simpler role-based routing
  }

  return <>{children}</>;
}
