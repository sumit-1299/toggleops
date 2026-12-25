import { Router } from 'express';

const router = Router();

router.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'toggleops-api',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

export default router;
