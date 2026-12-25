import { Router } from 'express';

import { getDatabaseStatus, pingDatabase } from '../config/database.js';

const router = Router();

router.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'toggleops-api',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

export async function readinessHandler(req, res) {
  const timestamp = new Date().toISOString();

  try {
    const dbStatus = getDatabaseStatus();

    if (!dbStatus.connected) {
      return res.status(503).json({
        status: 'not_ready',
        service: 'toggleops-api',
        database: dbStatus.state,
        timestamp,
      });
    }

    const isResponsive = await pingDatabase();

    if (!isResponsive) {
      return res.status(503).json({
        status: 'not_ready',
        service: 'toggleops-api',
        database: 'unavailable',
        timestamp,
      });
    }

    return res.status(200).json({
      status: 'ready',
      service: 'toggleops-api',
      database: 'connected',
      timestamp,
    });
  } catch {
    return res.status(503).json({
      status: 'not_ready',
      service: 'toggleops-api',
      database: 'unavailable',
      timestamp,
    });
  }
}

export default router;
