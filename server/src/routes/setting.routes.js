import { Router } from 'express';

import {
  create,
  getByKey,
  list,
  remove,
  updateDescription,
  updateValue,
} from '../controllers/setting.controller.js';

// Inherits authentication middleware and :projectId param from project.routes.js
const router = Router({ mergeParams: true });

router.post('/', create);
router.get('/', list);
router.get('/:key', getByKey);
router.patch('/:key/value', updateValue);
router.patch('/:key/description', updateDescription);
router.delete('/:key', remove);

export default router;
