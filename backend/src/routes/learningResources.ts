import { Router } from 'express';
import LearningResourceController from '../controllers/LearningResourceController.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', LearningResourceController.forCareer);
router.get('/mine', LearningResourceController.mine);
router.put('/:resourceId/status', LearningResourceController.setStatus);

export default router;
