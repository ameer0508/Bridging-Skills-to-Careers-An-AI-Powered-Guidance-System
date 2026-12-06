import { Router } from 'express';
import SystemController from '../controllers/SystemController.js';
import { requireDiagnosticsAccess } from '../middlewares/diagnostics.js';

/** Status, health and API index endpoints, mounted at the root of the app. */
const router = Router();

router.get('/', SystemController.root);
router.get('/api/v1/realtime', requireDiagnosticsAccess, SystemController.realtime);
router.get('/health', SystemController.health);
router.get('/api/v1', SystemController.apiIndex);

export default router;
