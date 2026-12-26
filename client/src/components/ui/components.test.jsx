import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  Button,
  EnvironmentBadge,
  ErrorState,
  Input,
  PasswordInput,
  ToggleSwitch,
} from './index.js';

describe('Button', () => {
  it('calls onClick when enabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeEnabled();

    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('prevents interaction when disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeDisabled();

    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('disables button and sets aria-busy when loading', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Saving…
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Saving…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');

    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Input', () => {
  it('associates label and hint text accessibly', () => {
    render(
      <Input
        label="Setting key"
        hint="Lowercase letters, numbers, and underscores only."
        placeholder="dark_mode"
      />,
    );

    const input = screen.getByLabelText('Setting key');
    expect(input).toHaveAttribute('placeholder', 'dark_mode');
    expect(input).toHaveAccessibleDescription(
      'Lowercase letters, numbers, and underscores only.',
    );
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('exposes error message with alert role and aria-invalid', () => {
    render(
      <Input
        label="Setting key"
        hint="Ignored when error is shown"
        error="Key must start with a lowercase letter."
      />,
    );

    const input = screen.getByLabelText('Setting key');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Key must start with a lowercase letter.');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Key must start with a lowercase letter.',
    );
  });
});

describe('PasswordInput', () => {
  it('toggles input type between password and text', async () => {
    const user = userEvent.setup();
    render(<PasswordInput label="Password" defaultValue="secret-value" />);

    const input = screen.getByLabelText('Password');
    const toggle = screen.getByRole('button', { name: 'Show password' });

    expect(input).toHaveAttribute('type', 'password');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input).toHaveAttribute('type', 'password');
  });
});

describe('ToggleSwitch', () => {
  function ControlledSwitch({ initial = false, disabled = false }) {
    const [checked, setChecked] = useState(initial);
    return (
      <ToggleSwitch
        label="dark_mode"
        checked={checked}
        disabled={disabled}
        onCheckedChange={setChecked}
        onLabel="Enabled"
        offLabel="Disabled"
      />
    );
  }

  it('toggles via keyboard Space and Enter keys and updates state text', async () => {
    const user = userEvent.setup();
    render(<ControlledSwitch initial={false} />);

    const toggle = screen.getByRole('switch', { name: 'dark_mode' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Disabled')).toBeInTheDocument();

    toggle.focus();
    await user.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Enabled')).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Disabled')).toBeInTheDocument();
  });

  it('does not toggle when disabled', async () => {
    const user = userEvent.setup();
    render(<ControlledSwitch initial={false} disabled />);

    const toggle = screen.getByRole('switch', { name: 'dark_mode' });
    expect(toggle).toBeDisabled();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');
  });
});

describe('EnvironmentBadge', () => {
  it('renders distinct badges for development, staging, and production', () => {
    render(
      <div>
        <EnvironmentBadge environment="development" />
        <EnvironmentBadge environment="staging" />
        <EnvironmentBadge environment="production" />
      </div>,
    );

    const dev = screen.getByText('Development');
    const staging = screen.getByText('Staging');
    const prod = screen.getByText('Production');

    expect(dev).toHaveAttribute('data-environment', 'development');
    expect(staging).toHaveAttribute('data-environment', 'staging');
    expect(prod).toHaveAttribute('data-environment', 'production');
  });

  it('supports compact label for development', () => {
    render(<EnvironmentBadge environment="development" compact />);
    expect(screen.getByText('Dev')).toHaveAttribute('data-environment', 'development');
  });
});

describe('ErrorState', () => {
  it('displays error code and triggers retry callback', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <ErrorState
        title="Failed to load"
        message="Server unavailable"
        code="NETWORK_ERROR"
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('NETWORK_ERROR')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
