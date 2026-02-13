import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';

import { ProtectedRoute } from './ProtectedRoute';

const TOKEN_KEY = 'aquaerp_auth_token';
const USER_KEY = 'aquaerp_user';

function renderProtectedRoute(allowedRoles?: Array<'EMPLOYEE' | 'MANAGER' | 'ADMIN'>) {
  render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/app/dashboard" element={<div>Employee Dashboard</div>} />
        <Route
          path="/protected"
          element={
            <ProtectedRoute allowedRoles={allowedRoles}>
              <div>Protected Content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('redirects unauthenticated users to login', () => {
    renderProtectedRoute();

    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('redirects authenticated users without required role', () => {
    localStorage.setItem(TOKEN_KEY, 'test-token');
    localStorage.setItem(
      USER_KEY,
      JSON.stringify({
        id: 'u1',
        email: 'employee@example.com',
        first_name: 'Emp',
        last_name: 'User',
        employee_profile: {
          id: 'ep1',
          role: 'EMPLOYEE'
        }
      })
    );

    renderProtectedRoute(['MANAGER']);

    expect(screen.getByText('Employee Dashboard')).toBeInTheDocument();
  });

  it('allows authenticated users with required role', () => {
    localStorage.setItem(TOKEN_KEY, 'test-token');
    localStorage.setItem(
      USER_KEY,
      JSON.stringify({
        id: 'u2',
        email: 'manager@example.com',
        first_name: 'Mgr',
        last_name: 'User',
        employee_profile: {
          id: 'ep2',
          role: 'MANAGER'
        }
      })
    );

    renderProtectedRoute(['MANAGER']);

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });
});
