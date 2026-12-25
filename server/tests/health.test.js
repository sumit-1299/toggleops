import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';

import * as database from '../src/config/database.js';
import app from '../src/app.js';

describe('Health Check API', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it('should return HTTP 200', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
  });

  it('should return correct service information', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.body.status).toBe('ok');
    expect(response.body.service).toBe('toggleops-api');
  });

  it('should return a valid timestamp', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(Date.parse(response.body.timestamp)).not.toBeNaN();
  });

  it('should return a non-negative uptime', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.body.uptime).toBeGreaterThanOrEqual(0);
  });

  it('should return 404 for unknown routes', async () => {
    const response = await request(app).get('/api/v1/unknown');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Requested endpoint does not exist',
      },
    });
  });

  it('should include representative Helmet security headers', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('should allow CORS requests from the configured origin', async () => {
    const response = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');

    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('should keep /api/v1/health returning HTTP 200 when database is disconnected', async () => {
    vi.spyOn(database, 'getDatabaseStatus').mockReturnValue({
      connected: false,
      state: 'disconnected',
    });

    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
  });

  it('should return HTTP 200 from /api/v1/ready when database is connected and responsive', async () => {
    vi.spyOn(database, 'getDatabaseStatus').mockReturnValue({
      connected: true,
      state: 'connected',
    });
    vi.spyOn(database, 'pingDatabase').mockResolvedValue(true);

    const response = await request(app).get('/api/v1/ready');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ready');
    expect(response.body.service).toBe('toggleops-api');
    expect(response.body.database).toBe('connected');
    expect(Date.parse(response.body.timestamp)).not.toBeNaN();
    expect(response.text).not.toContain('mongodb');
  });

  it('should return HTTP 503 from /api/v1/ready when database is disconnected', async () => {
    vi.spyOn(database, 'getDatabaseStatus').mockReturnValue({
      connected: false,
      state: 'disconnected',
    });
    const pingSpy = vi.spyOn(database, 'pingDatabase');

    const response = await request(app).get('/api/v1/ready');

    expect(response.status).toBe(503);
    expect(response.body.status).toBe('not_ready');
    expect(response.body.service).toBe('toggleops-api');
    expect(response.body.database).toBe('disconnected');
    expect(Date.parse(response.body.timestamp)).not.toBeNaN();
    expect(pingSpy).not.toHaveBeenCalled();
  });

  it('should return HTTP 503 from /api/v1/ready when database ping fails', async () => {
    vi.spyOn(database, 'getDatabaseStatus').mockReturnValue({
      connected: true,
      state: 'connected',
    });
    vi.spyOn(database, 'pingDatabase').mockResolvedValue(false);

    const response = await request(app).get('/api/v1/ready');

    expect(response.status).toBe(503);
    expect(response.body.status).toBe('not_ready');
    expect(response.body.database).toBe('unavailable');
    expect(Date.parse(response.body.timestamp)).not.toBeNaN();
  });

  it('should sanitize unexpected readiness errors', async () => {
    vi.spyOn(database, 'getDatabaseStatus').mockImplementation(() => {
      throw new Error('mongodb+srv://user:TopSecret@cluster.mongodb.net/toggleops');
    });

    const response = await request(app).get('/api/v1/ready');

    expect(response.status).toBe(503);
    expect(response.body.status).toBe('not_ready');
    expect(response.body.database).toBe('unavailable');
    expect(response.text).not.toContain('TopSecret');
    expect(response.text).not.toContain('cluster.mongodb.net');
    expect(response.text).not.toContain('mongodb+srv');
  });
});
