/**
 * Set Password Page
 */

import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { getApiError } from '../api/client';
import { Card, Input, Button } from '../components/common';
import { useSetPassword } from '../hooks';

const setPasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters'),
    password2: z.string().min(1, 'Please confirm your password')
  })
  .refine((data) => data.password === data.password2, {
    path: ['password2'],
    message: 'Passwords do not match'
  });

export function SetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setPasswordMutation = useSetPassword();
  const token = useMemo(() => searchParams.get('token')?.trim() || '', [searchParams]);

  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [errors, setErrors] = useState<{ password?: string; password2?: string; form?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrors({});

    const parsed = setPasswordSchema.safeParse({ password, password2 });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.issues.forEach((issue) => {
        if (issue.path[0]) {
          fieldErrors[issue.path[0].toString()] = issue.message;
        }
      });
      setErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await setPasswordMutation.mutateAsync({ token, password, password2 });
      setIsComplete(true);
    } catch (error) {
      setErrors({ form: getApiError(error) || 'Unable to set password' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md">
          <Card>
            <h1 className="mb-2 text-xl font-semibold text-slate-900">Invalid Invite Link</h1>
            <p className="mb-6 text-sm text-slate-600">
              This link is missing a token. Request a new invite from your administrator.
            </p>
            <Button fullWidth onClick={() => navigate('/login')}>
              Back to Login
            </Button>
          </Card>
        </div>
      </div>
    );
  }

  if (isComplete) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md">
          <Card>
            <h1 className="mb-2 text-xl font-semibold text-slate-900">Password Set</h1>
            <p className="mb-6 text-sm text-slate-600">
              Your account is now active. Continue to sign in.
            </p>
            <Button fullWidth onClick={() => navigate('/login')}>
              Continue to Login
            </Button>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-3xl font-bold text-aqua-600">AquaERP</h1>
          <p className="text-slate-500">Set your account password</p>
        </div>

        <Card>
          <h2 className="mb-6 text-center text-xl font-semibold text-slate-900">Create Password</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="New Password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={errors.password}
              placeholder="Enter a strong password"
              required
            />

            <Input
              label="Confirm Password"
              type="password"
              autoComplete="new-password"
              value={password2}
              onChange={(event) => setPassword2(event.target.value)}
              error={errors.password2}
              placeholder="Re-enter your password"
              required
            />

            {errors.form ? <p className="text-sm text-red-600">{errors.form}</p> : null}

            <Button
              type="submit"
              fullWidth
              size="lg"
              isLoading={isSubmitting || setPasswordMutation.isPending}
              disabled={!password || !password2}
            >
              Set Password
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-slate-500">
            Already set your password?{' '}
            <Link className="text-aqua-600 hover:text-aqua-700" to="/login">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
