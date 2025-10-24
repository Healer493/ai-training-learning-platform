import express from 'express';
import { authenticate } from '@/middleware/auth';

const router = express.Router();

router.use(authenticate);

// TODO: Implement chat controllers
router.get('/', (req, res) => {
  res.json({ message: 'Chat sessions endpoint - TODO' });
});

export default router;