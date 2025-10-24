import express from 'express';
import { authenticate } from '@/middleware/auth';

const router = express.Router();

router.use(authenticate);

// TODO: Implement upload controllers
router.post('/', (req, res) => {
  res.json({ message: 'File upload endpoint - TODO' });
});

export default router;