import { describe, it, expect } from 'vitest';
import request from 'supertest';

import app from '../src/app.js';

describe('Health Check API', () => {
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
});
