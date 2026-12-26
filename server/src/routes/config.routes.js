import { Router } from 'express';

import { disableConfigCaching, getConfig } from '../controllers/config.controller.js';

// Inherits authentication middleware and :projectId param from project.routes.js
const router = Router({ mergeParams: true });

router.use(disableConfigCaching);
router.get('/', getConfig);

export default router;
