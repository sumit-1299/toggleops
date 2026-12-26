import { useNavigate } from 'react-router-dom';
import { LogOut, Mail, User } from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '../components/layout/Logo.jsx';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ThemeToggle,
} from '../components/ui/index.js';
import { useCurrentUser, useLogout } from '../features/auth/useAuth.js';
import { getAuthErrorMessage } from '../features/auth/authUtils.js';

export function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const logoutMutation = useLogout();

  const handleLogout = async () => {
    if (logoutMutation.isPending) return;

    try {
      await logoutMutation.mutateAsync();
      toast.success('Signed out');
      navigate('/login', { replace: true });
    } catch (error) {
      toast.error('Sign out failed', {
        description: getAuthErrorMessage(error, 'login'),
      });
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="border-b border-border bg-bg-secondary/80">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo markSize={24} />

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Button
              variant="secondary"
              size="sm"
              loading={logoutMutation.isPending}
              disabled={logoutMutation.isPending}
              onClick={handleLogout}
            >
              {!logoutMutation.isPending && (
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
        <div className="space-y-1.5">
          <Badge variant="accent" className="font-mono text-[11px] uppercase">
            Authenticated
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            Welcome{user?.name ? `, ${user.name}` : ''}
          </h1>
          <p className="max-w-xl text-sm text-text-secondary">
            Your ToggleOps session is active. Project workspaces, environment flags, audit
            history, and the consumer playground will be added in the next phase.
          </p>
        </div>

        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>Account details</CardTitle>
            <CardDescription>
              Loaded from your authenticated ToggleOps session.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3 rounded-md border border-border bg-bg-secondary px-3.5 py-2.5">
              <User className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs text-text-secondary">Name</p>
                <p className="truncate text-sm font-medium text-text">{user?.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-md border border-border bg-bg-secondary px-3.5 py-2.5">
              <Mail className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs text-text-secondary">Email</p>
                <p className="truncate font-mono text-[13px] text-text">{user?.email}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
