import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, PasswordInput } from '../components/ui/index.js';
import { AuthLayout } from '../features/auth/components/AuthLayout.jsx';
import { loginFormSchema } from '../features/auth/authSchemas.js';
import { getAuthErrorMessage, getSafeReturnTo } from '../features/auth/authUtils.js';
import { useLogin } from '../features/auth/useAuth.js';

export function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const loginMutation = useLogin();
  const [formError, setFormError] = useState(null);

  const prefilledEmail =
    typeof location.state?.registeredEmail === 'string'
      ? location.state.registeredEmail
      : '';
  const returnTo = getSafeReturnTo(location.state?.from, '/dashboard');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginFormSchema),
    mode: 'onTouched',
    defaultValues: {
      email: prefilledEmail,
      password: '',
    },
  });

  const isBusy = isSubmitting || loginMutation.isPending;

  const onSubmit = async (values) => {
    if (loginMutation.isPending) return;
    setFormError(null);

    try {
      await loginMutation.mutateAsync({
        email: values.email,
        password: values.password,
      });
      toast.success('Signed in successfully');
      navigate(returnTo, { replace: true });
    } catch (error) {
      setFormError(getAuthErrorMessage(error, 'login'));
    }
  };

  return (
    <AuthLayout>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-text">
            Welcome back
          </h2>
          <p className="text-sm text-text-secondary">
            Sign in to manage feature flags and runtime configuration.
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-danger-border bg-danger-subtle px-3.5 py-2.5 text-sm text-danger-text"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            inputMode="email"
            spellCheck={false}
            placeholder="you@example.com"
            disabled={isBusy}
            error={errors.email?.message}
            {...register('email')}
          />

          <PasswordInput
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            disabled={isBusy}
            error={errors.password?.message}
            {...register('password')}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isBusy}
            disabled={isBusy}
            className="mt-2 w-full"
          >
            {isBusy ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <p className="text-center text-sm text-text-secondary">
          Don&apos;t have an account?{' '}
          <Link
            to="/register"
            className="font-medium text-accent-text underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Create an account
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
