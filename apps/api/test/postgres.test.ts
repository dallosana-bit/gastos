import { describe, expect, it } from 'vitest';
import { strictSsl } from '../src/db/postgres';

describe('strictSsl', () => {
  it('asks for full verification where the driver would otherwise warn', () => {
    const url = 'postgresql://user:p%40ss@ep-x-pooler.aws.neon.tech/neondb?sslmode=require&channel_binding=require';
    expect(strictSsl(url)).toBe(
      'postgresql://user:p%40ss@ep-x-pooler.aws.neon.tech/neondb?sslmode=verify-full&channel_binding=require',
    );
  });

  it('leaves other connection strings exactly as they are', () => {
    for (const url of [
      'postgres://user:pass@localhost:5432/gastos',
      'postgres://user:pass@host/db?sslmode=verify-full',
      'postgres://user:pass@host/db?sslmode=disable',
    ]) {
      expect(strictSsl(url)).toBe(url);
    }
  });
});
