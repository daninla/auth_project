import type { Session } from '@auth/contracts';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SessionsPage } from '@/pages/sessions';
import { sessionService } from '@/services/session';
import { renderWithApp } from './render';

const session = (override: Partial<Session>): Session => ({
  id: 'a',
  current: false,
  deviceName: 'macOS',
  browser: 'Firefox',
  ipAddress: '203.0.113.7',
  createdAt: '2026-01-01T10:00:00.000Z',
  lastActivityAt: '2026-01-01T11:00:00.000Z',
  expiresAt: '2026-01-08T10:00:00.000Z',
  ...override,
});

describe('sessions page', () => {
  it('lists sessions and revokes another one', async () => {
    vi.spyOn(sessionService, 'list').mockResolvedValue({
      items: [
        session({ id: 'current', current: true, browser: 'Chrome' }),
        session({ id: 'other' }),
      ],
      nextCursor: null,
    });
    const revoke = vi.spyOn(sessionService, 'revoke').mockResolvedValue();
    const { user } = renderWithApp(<SessionsPage />);

    expect(await screen.findByText('Chrome on macOS')).toBeDefined();
    expect(screen.getByText('This device')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Revoke' }));
    await waitFor(() =>
      expect(revoke).toHaveBeenCalledWith(expect.objectContaining({ id: 'other' })),
    );
  });

  it('shows the empty state', async () => {
    vi.spyOn(sessionService, 'list').mockResolvedValue({ items: [], nextCursor: null });
    renderWithApp(<SessionsPage />);
    expect(await screen.findByText('No active sessions.')).toBeDefined();
  });

  it('shows an error', async () => {
    vi.spyOn(sessionService, 'list').mockRejectedValue(new Error('down'));
    renderWithApp(<SessionsPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('Cannot reach the server');
  });
});
