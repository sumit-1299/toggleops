import { Router } from 'express';

import {
  getCurrentUser,
  login,
  logout,
  register,
} from '../controllers/auth.controller.js';
import authenticate from '../middleware/authenticate.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticate, getCurrentUser);

// Cookie-based logout clears the browser cookie only; it does not revoke
// a previously copied JWT before its expiration time (exp).
router.post('/logout', logout);

export default router;
