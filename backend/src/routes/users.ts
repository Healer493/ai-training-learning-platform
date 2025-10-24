import express from 'express';
import { authenticate, authorize } from '@/middleware/auth';

const router = express.Router();

// All user routes require authentication
router.use(authenticate);

// TODO: Implement user controllers
router.get('/profile', (req, res) => {
  res.json({ message: 'User profile endpoint - TODO' });
});

export default router;