import { compare } from 'bcryptjs';
import type { QueryRunner } from 'typeorm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BootstrapSuperAdmin1796083200000 } from './1796083200000-BootstrapSuperAdmin.js';

describe('bootstrap Super Admin migration', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  }, 15_000);

  it('does not change existing Super Admin accounts', async () => {
    vi.stubEnv('BOOTSTRAP_SUPER_ADMIN_PASSWORD', '');
    const query = vi.fn(
      async (
        _sql: string,
        _parameters?: unknown[],
      ): Promise<{ id: string }[]> => [{ id: 'existing-admin' }],
    );

    await new BootstrapSuperAdmin1796083200000().up({
      query,
    } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledTimes(1);
  });

  it('requires a strong bootstrap password when no Super Admin exists', async () => {
    vi.stubEnv('BOOTSTRAP_SUPER_ADMIN_PASSWORD', 'weak');
    const query = vi.fn(
      async (
        _sql: string,
        _parameters?: unknown[],
      ): Promise<{ id: string }[]> => [],
    );

    await expect(
      new BootstrapSuperAdmin1796083200000().up({
        query,
      } as unknown as QueryRunner),
    ).rejects.toThrow('Set BOOTSTRAP_SUPER_ADMIN_PASSWORD');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('does not promote an existing account that uses the default email', async () => {
    vi.stubEnv('BOOTSTRAP_SUPER_ADMIN_PASSWORD', 'Str0ng-Bootstrap-Password!');
    const query = vi
      .fn(
        async (
          _sql: string,
          _parameters?: unknown[],
        ): Promise<{ id: string }[]> => [],
      )
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'existing-user' }]);

    await expect(
      new BootstrapSuperAdmin1796083200000().up({
        query,
      } as unknown as QueryRunner),
    ).rejects.toThrow('already assigned to a non-Super Admin account');
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('creates an active Super Admin with a hashed bootstrap password', async () => {
    const password = 'Str0ng-Bootstrap-Password!';
    vi.stubEnv('BOOTSTRAP_SUPER_ADMIN_PASSWORD', password);
    const query = vi.fn(
      async (
        _sql: string,
        _parameters?: unknown[],
      ): Promise<{ id: string }[]> => [],
    );

    await new BootstrapSuperAdmin1796083200000().up({
      query,
    } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[1][1]).toEqual(['it.mspaces@gmail.com']);
    expect(query.mock.calls[2][0]).toContain("'SUPER_ADMIN'");
    expect(query.mock.calls[2][0]).toContain("'ACTIVE'");
    const storedHash = query.mock.calls[2][1]?.[3];
    if (typeof storedHash !== 'string') {
      throw new Error('Expected the migration to store a password hash.');
    }
    expect(await compare(password, storedHash)).toBe(true);
    expect(storedHash).not.toBe(password);
  });
});
