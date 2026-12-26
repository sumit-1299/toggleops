import { Router } from 'express';

import authenticate from '../middleware/authenticate.js';
import { create, getById, list, update } from '../controllers/project.controller.js';
import settingRoutes from './setting.routes.js';
import historyRoutes from './history.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import configRoutes from './config.routes.js';

const router = Router();

router.use(authenticate);

router.post('/', create);
router.get('/', list);
router.use('/:projectId/settings', settingRoutes);
router.use('/:projectId/history', historyRoutes);
router.use('/:projectId/dashboard', dashboardRoutes);
router.use('/:projectId/config', configRoutes);
router.get('/:id', getById);
router.patch('/:id', update);

export default router;
