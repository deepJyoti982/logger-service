import express from 'express';
import { getAllBranches } from '../controllers/branchController.js';
import { verifyAccessTokenMiddleware } from '../../auth-service/middleware/authMiddleware.js';

const router = express.Router();

router.get('/available-area', verifyAccessTokenMiddleware, getAllBranches);

export default router;