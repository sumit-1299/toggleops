import { Router } from 'express';

import { getHistory } from '../controllers/history.controller.js';

// Inherits authentication middleware and :projectId param from project.routes.js
const router = Router({ mergeParams: true });

router.get('/', getHistory);

export default router;
