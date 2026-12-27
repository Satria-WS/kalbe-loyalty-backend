import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from './app';

describe('API smoke', () => {
  it('returns the root health response', async () => {
    const response = await request(app).get('/api/');
    expect(response.status).toBe(200);
    expect(response.text).toBe('app is working');
  });

  it('rejects unauthenticated me requests', async () => {
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(401);
  });
});
