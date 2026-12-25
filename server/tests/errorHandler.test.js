import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

import app from '../src/app.js';
import errorHandler from '../src/middleware/errorHandler.js';
import AppError from '../src/utils/AppError.js';

describe('Centralized Error Handling', () => {
  it('should return 400 for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/v1/test')
      .set('Content-Type', 'application/json')
      .send('{"name":');

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('INVALID_JSON');
    expect(typeof response.body.error.message).toBe('string');
  });

  it('should return 413 for oversized payloads', async () => {
    const response = await request(app)
      .post('/api/v1/test')
      .send({
        data: 'a'.repeat(110000),
      });

    expect(response.status).toBe(413);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(typeof response.body.error.message).toBe('string');
  });

  it('should handle custom application errors', async () => {
    const testApp = express();

    testApp.get('/test', (req, res, next) => {
      next(new AppError('Invalid input', 400, 'BAD_REQUEST'));
    });

    testApp.use(errorHandler);

    const response = await request(testApp).get('/test');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Invalid input',
      },
    });
  });

  it('should handle unexpected server errors safely', async () => {
    const testApp = express();
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    testApp.get('/test', () => {
      throw new Error('Sensitive internal database error');
    });

    testApp.use(errorHandler);

    try {
      const response = await request(testApp).get('/test');

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      });
      expect(response.text).not.toContain('Sensitive internal database error');
      expect(consoleErrorSpy).toHaveBeenCalledWith('Unexpected server error:', 'Error');
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('should delegate to next when headers have already been sent', () => {
    const err = new Error('Stream error');
    const req = {};
    const res = {
      headersSent: true,
      status: vi.fn(),
      json: vi.fn(),
    };
    const next = vi.fn();

    errorHandler(err, req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(err);
    expect(res.status).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});
