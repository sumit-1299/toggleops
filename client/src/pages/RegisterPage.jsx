import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Check, Circle } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, PasswordInput } from '../components/ui/index.js';
import { AuthLayout } from '../features/auth/components/AuthLayout.jsx';
import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_LENGTH,
  getUtf8ByteLength,
  registerFormSchema,
} from '../features/auth/authSchemas.js';
import { getAuthErrorMessage } from '../features/auth/authUtils.js';
import { useRegister } from '../features/auth/useAuth.js';
import { cn } from '../lib/utils.js';

function PasswordRequirements({ password }) {
  const lengthMet = password.length >= MIN_PASSWORD_LENGTH;
  const byteLength = getUtf8ByteLength(password);
  const bytesExceeded = byteLength > MAX_PASSWORD_BYTES;

  return (
    <ul
      id="password-requirements"
      aria-label="Password requirements"
      className="space-y-1 pt-0.5 text-xs"
    >
      <li
        className={cn(
          'flex items-center gap-1.5',
          lengthMet ? 'text-accent-text' : 'text-text-secondary',
        )}
      >
        {lengthMet ? (
          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
        )}
        <span>
          {MIN_PASSWORD_LENGTH}+ characters
          <span className="sr-only">{lengthMet ? ' (met)' : ' (not met)'}</span>
        </span>
      </li>

      <li
        className={cn(
          'flex items-center gap-1.5',
          bytesExceeded
            ? 'text-danger-text'
            : password.length > 0
              ? 'text-accent-text'
              : 'text-text-secondary',
        )}
      >
        {bytesExceeded ? (
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : password.length > 0 ? (
          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
        )}
        <span>
          Up to {MAX_PASSWORD_BYTES} bytes
          {password.length > 0 && (
            <span className="ml-1 font-mono text-[11px]">
              ({byteLength}/{MAX_PASSWORD_BYTES})
            </span>
          )}
          <span className="sr-only">
            {bytesExceeded ? ' (exceeded)' : ' (within limit)'}
          </span>
        </span>
      </li>
    </ul>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const registerMutation = useRegister();
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerFormSchema),
    mode: 'onTouched',
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const passwordValue = useWatch({ control, name: 'password', defaultValue: '' });
  const isBusy = isSubmitting || registerMutation.isPending;

  const onSubmit = async (values) => {
    if (registerMutation.isPending) return;
    setFormError(null);

    try {
      await registerMutation.mutateAsync({
        name: values.name,
        email: values.email,
        password: values.password,
      });
      toast.success('Account created', {
        description: 'Sign in with your email and password to continue.',
      });
      navigate('/login', {
        replace: true,
        state: { registeredEmail: values.email },
      });
    } catch (error) {
      setFormError(getAuthErrorMessage(error, 'register'));
    }
  };

  return (
    <AuthLayout>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-text">
            Create your account
          </h2>
          <p className="text-sm text-text-secondary">
            Start managing feature flags and configurations in minutes.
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
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Ada Lovelace"
            disabled={isBusy}
            error={errors.name?.message}
            {...register('name')}
          />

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

          <div className="space-y-1.5">
            <PasswordInput
              label="Password"
              autoComplete="new-password"
              placeholder="At least 12 characters"
              disabled={isBusy}
              aria-describedby="password-requirements"
              error={errors.password?.message}
              {...register('password')}
            />
            <PasswordRequirements password={passwordValue} />
          </div>

          <PasswordInput
            label="Confirm password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            disabled={isBusy}
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isBusy}
            disabled={isBusy}
            className="mt-2 w-full"
          >
            {isBusy ? 'Creating account…' : 'Create account'}
          </Button>
        </form>

        <p className="text-center text-sm text-text-secondary">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-accent-text underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
