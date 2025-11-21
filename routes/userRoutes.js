import express from 'express';
import upload from '../middleware/fileUpload.js';
import * as userController from '../controllers/userController.js';
import { verifyAccessTokenMiddleware } from '../../auth-service/middleware/authMiddleware.js';


const router = express.Router();

// Authentication
router.post('/register', userController.register);
router.post('/verify-otp', userController.verifyOtp);
router.post('/set-password', userController.setPassword);
router.post('/login', userController.login);
router.post('/forgot-password', userController.forgotPassword);
router.post('/reset-password', verifyAccessTokenMiddleware, userController.resetPassword);

// Profile Management
router.get('/profile', verifyAccessTokenMiddleware, userController.getUserProfile);
router.put("/update-profile", verifyAccessTokenMiddleware, upload.fields([{ name: "profileImage", maxCount: 1 }]), userController.updateProfile);
// router.delete('/account', verifyAccessTokenMiddleware, deleteAccount);

// Preferences
// router.put('/preferences', verifyAccessTokenMiddleware, updatePreferences);

// Documents
// router.post('/documents', verifyAccessTokenMiddleware, upload.array('documents', 3), uploadDocuments);

// // Payment Methods
// router.get('/payment-methods', verifyAccessTokenMiddleware, listPaymentMethods);
// router.post('/payment-methods', verifyAccessTokenMiddleware, addPaymentMethod);

// Ride History
// router.get('/rides', verifyAccessTokenMiddleware, getRideHistory);

// Emergency Contact Routes
router.post('/emergency-contacts', verifyAccessTokenMiddleware, userController.addEmergencyContact);
router.get('/emergency-contacts', verifyAccessTokenMiddleware, userController.getEmergencyContacts);
router.put('/emergency-contacts/:contactId', verifyAccessTokenMiddleware, userController.updateEmergencyContact);
router.delete('/emergency-contacts/:contactId', verifyAccessTokenMiddleware, userController.deleteEmergencyContact);

//relation to user profile
router.get('/relations', verifyAccessTokenMiddleware, userController.getAllRelations);

//Reviews
router.post('/user-reviews', verifyAccessTokenMiddleware, userController.addUserReview);
router.post('/user-trip-reviews', verifyAccessTokenMiddleware, userController.addUserTripReview);



router.patch("/delete-account/send-otp", verifyAccessTokenMiddleware, userController.sendDeleteProfileOTP);
router.patch("/delete-account/verify", verifyAccessTokenMiddleware, userController.verifyAndDeleteProfile);

router.patch("/deactivate-account/send-otp", verifyAccessTokenMiddleware, userController.sendDeactivateAccountOTP);
router.patch("/deactivate-account/verify", verifyAccessTokenMiddleware, userController.verifyAndDeactivateAccount);

export default router;
