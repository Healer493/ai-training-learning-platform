import express from 'express';
import { authenticate } from '@/middleware/auth';

const router = express.Router();

router.use(authenticate);

// TODO: Implement quiz controllers
router.get('/', (req, res) => {
  res.json({ message: 'Quizzes endpoint - TODO' });
});

export default router;