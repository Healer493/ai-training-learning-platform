import express from 'express';
import { authenticate } from '@/middleware/auth';

const router = express.Router();

router.use(authenticate);

// TODO: Implement lesson controllers
router.get('/', (req, res) => {
  res.json({ message: 'Lessons endpoint - TODO' });
});

export default router;