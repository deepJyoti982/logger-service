import express from 'express';
import * as bannerController from '../controllers/bannerController.js';
import { verifyAccessTokenMiddleware } from '../../auth-service/middleware/authMiddleware.js';

const router = express.Router();

router.get('/banners',verifyAccessTokenMiddleware, bannerController.getAllBanners);
router.get('/banners/:bannerId',verifyAccessTokenMiddleware, bannerController.getBannerDetails);


export default router;