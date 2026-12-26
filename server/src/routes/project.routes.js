import { Router } from 'express';

import authenticate from '../middleware/authenticate.js';
import { create, getById, list, update } from '../controllers/project.controller.js';
import settingRoutes from './setting.routes.js';

const router = Router();

router.use(authenticate);

router.post('/', create);
router.get('/', list);
router.use('/:projectId/settings', settingRoutes);
router.get('/:id', getById);
router.patch('/:id', update);

export default router;
