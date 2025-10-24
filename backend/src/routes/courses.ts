import express from 'express';
import { authenticate } from '@/middleware/auth';

const router = express.Router();

// All course routes require authentication
router.use(authenticate);

// TODO: Implement course controllers
router.get('/', (req, res) => {
  res.json({ message: 'Courses list endpoint - TODO' });
});

export default router;