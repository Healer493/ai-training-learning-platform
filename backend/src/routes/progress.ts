import express from 'express';
import { authenticate } from '@/middleware/auth';

const router = express.Router();

router.use(authenticate);

// TODO: Implement progress controllers
router.get('/', (req, res) => {
  res.json({ message: 'Progress endpoint - TODO' });
});

export default router;