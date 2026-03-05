/**
 * Login Page
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useLogin } from '../hooks';
import { isManager } from '../utils/auth';
import { getApiError } from '../api/client';
import { Card, Input, PasswordInput, Button } from '../components/common';

const loginSchema = z.object({
  email: z.string().min(1, 'Email is required').email('Invalid email format'),
  password: z.string().min(1, 'Password is required')
});

const LAST_EMAIL_KEY = 'aquaerp_last_email';

export function LoginPage() {
  const navigate = useNavigate();
  const login = useLogin();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load last used email on mount
  useEffect(() => {
    const lastEmail = localStorage.getItem(LAST_EMAIL_KEY);
    if (lastEmail) {
      setEmail(lastEmail);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        if (issue.path[0]) {
          fieldErrors[issue.path[0].toString()] = issue.message;
        }
      });
      setErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);

    try {
      await login.mutateAsync({ email, password });
      // Save email for next time
      localStorage.setItem(LAST_EMAIL_KEY, email);
      if (isManager()) {
        navigate('/app/manager');
      } else {
        navigate('/app/dashboard');
      }
    } catch (error) {
      setErrors({ password: getApiError(error) || 'Login failed' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-3xl font-bold text-aqua-600">AquaERP</h1>
          <p className="text-slate-500">Workforce Operations Management</p>
        </div>

        <Card>
          <h2 className="mb-6 text-center text-xl font-semibold text-slate-900">Sign In</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
              placeholder="your.email@company.com"
              required
            />

            <PasswordInput
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              placeholder="**********"
              required
            />

            <Button
              type="submit"
              fullWidth
              size="lg"
              isLoading={isSubmitting || login.isPending}
              disabled={!email || !password}
            >
              Sign In
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-slate-500">Contact your administrator if you need access.</p>
        </Card>
      </div>
    </div>
  );
}
