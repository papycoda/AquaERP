/**
 * Authentication Utilities
 */

const TOKEN_KEY = 'aquaerp_auth_token';
const USER_KEY = 'aquaerp_user';

export interface StoredUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  employee_profile: {
    id: string;
    role: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
    is_it_staff?: boolean;
  };
}

/**
 * Store auth token.
 *
 * Deprecated: browser authentication now uses an HttpOnly cookie set by the
 * backend login endpoint. Keep this function as a compatibility no-op for
 * existing callers while ensuring raw tokens are not stored in localStorage.
 */
export function setToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

/**
 * Get auth token.
 *
 * Deprecated: tokens are intentionally not exposed to browser JavaScript.
 */
export function getToken(): string | null {
  return null;
}

/**
 * Clear auth token
 */
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

/**
 * Store user data
 */
export function setUser(user: StoredUser): void {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

/**
 * Get stored user data
 */
export function getUser(): StoredUser | null {
  try {
    const data = localStorage.getItem(USER_KEY);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

/**
 * Clear user data
 */
export function clearUser(): void {
  localStorage.removeItem(USER_KEY);
}

/**
 * Clear all auth data
 */
export function clearAuth(): void {
  clearToken();
  clearUser();
}

/**
 * Get user role from stored user
 */
export function getUserRole(): 'EMPLOYEE' | 'MANAGER' | 'ADMIN' | null {
  const user = getUser();
  return user?.employee_profile?.role || null;
}

/**
 * Check if user is authenticated
 */
export function isAuthenticated(): boolean {
  return !!getUser();
}

/**
 * Check if user has manager role
 */
export function isManager(): boolean {
  const role = getUserRole();
  return role === 'MANAGER';
}

/**
 * Check if user has admin role
 */
export function isAdmin(): boolean {
  return getUserRole() === 'ADMIN';
}

/**
 * Check if user has manager or admin role
 */
export function isManagerOrAdmin(): boolean {
  const role = getUserRole();
  return role === 'MANAGER' || role === 'ADMIN';
}

/**
 * Check if user is IT staff
 * Note: This checks the stored user data. For fresh data, use the API.
 */
export function isITStaff(): boolean {
  const user = getUser();
  return user?.employee_profile?.is_it_staff === true;
}

/**
 * Check if user is IT staff or Admin
 * Used for user provisioning workflow
 */
export function isITStaffOrAdmin(): boolean {
  return isITStaff() || isAdmin();
}
