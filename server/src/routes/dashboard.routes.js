import { Router } from 'express';

import { getDashboard } from '../controllers/dashboard.controller.js';

// Inherits authentication middleware and :projectId param from project.routes.js
const router = Router({ mergeParams: true });

router.get('/', getDashboard);

export default router;
