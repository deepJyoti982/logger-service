import { connectDB } from '../config/db.js';
import { sendOTP, verifyOTP } from '../services/notifierService.js';
import { generateEmergencyId, generateUseerId } from '../utils/utils.js';
import { compareHash, getHashedText } from '../services/crypto.service.js';
import axios from 'axios'
import config from '../config/env.js';
import { generateRefreshToken } from '../../auth-service/utils/jwt.js';
import { getEpochTime, getExpiryTime, getPerformedBy } from '../../auth-service/utils/util.js';
import { uploadToCloudinary } from '../utils/cloudinaryUpload.js';

function initLog() {
  global.logs.logObj.application = global.CONFIG.PARENTS_APPLICATION_NAME;
  global.logs.logObj.file_name = "V1-userController";
}

export async function register(req, res) {
  let db = null;
  const contextId = req.headers['x-context-id'] || req.headers['x-request-id'] || req.id || 'unknown-context';
  try {
    const { mobile } = req.body;

    // Validate mobile number format
    if (!mobile || !/^\d{10}$/.test(mobile)) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "invalid_mobile",
        message: "Invalid mobile number format",
        metadata: {
          contextId,
          validation: {
            expected: "Exactly 10 digits (no country code)",
            received: mobile ? `${mobile.slice(0, 3)}****` : "null",
            timestamp: getEpochTime(),
          },
        },
      });
    }

    db = await connectDB();
    const userCol = db.collection('users');

    // DB call to fetch user
    const userDoc = await userCol.findOne(
      { mobile },
      {
        projection: {
          _id: 1,
          isVerified: 1,
          isActive: 1,
          lastOTPSentAt: 1,
          userId: 1
        }
      }
    );

    // If user is already verified and active → block
    if (userDoc?.isVerified && userDoc?.isActive) {
      return res.status(409).json({
        statusCode: 409,
        success: false,
        error: "user_exists",
        message: 'User already registered',
        recoverySuggestion: 'Try forgot password if you own this number or contact support',
        supportContact: 'help@getarider.in',
        metadata: {
          contextId,
          solution: "forgot_password",
          timestamp: getEpochTime()
        }
      });
    }

    // If unverified user exists → handle resend
    if (userDoc && !userDoc.isVerified) {
      const secondsSinceLastOTP = getEpochTime() - (userDoc.lastOTPSentAt || 0);
      if (secondsSinceLastOTP < 60) {
        return res.status(429).json({
          success: false,
          error: "rate_limited",
          message: 'Please wait 60 seconds before requesting another OTP',
          metadata: {
            contextId,
            retryAfter: 60 - secondsSinceLastOTP,
            expiry: getExpiryTime()
          }
        });
      }

      // Update timestamp and resend OTP
      await userCol.updateOne(
        { _id: userDoc._id },
        { $set: { lastOTPSentAt: getEpochTime(), updatedAt: getEpochTime() } }
      );

      const metadata = { mobile, contextId, userId: userDoc.userId };
      const otpResult = await sendOTP('register', mobile, metadata);

      if (!otpResult.success) {
        return res.status(502).json({
          statusCode: 502,
          success: false,
          error: "otp_failed",
          message: 'OTP service unavailable',
          retryAfter: '5 minutes',
          metadata: {
            contextId,
            providerError: otpResult.errorCode || "unknown",
            timestamp: getEpochTime()
          }
        });
      }

      return res.status(200).json({
        statusCode: 200,
        success: true,
        message: 'OTP resent successfully',
        userId: userDoc.userId,
        nextSteps: ['Verify OTP within 10 minutes']
      });
    }

    // If no user exists → insert new user
    const now = getEpochTime();
    const newUser = {
      mobile,
      firstName: null,
      lastName: null,
      userName: null,
      isBlocked: false,
      isDeleted: false,
      isEmailVerified: false,
      isPhoneVerified: false,
      isTwoFactorEnabled: false,
      isTwoFactorVerified: false,
      userId: generateUseerId(mobile),
      isVerified: false,
      isActive: false,
      createdAt: now,
      updatedAt: now,
      lastOTPSentAt: now,
      verificationAttempts: 0,
      profileDetails: {},
      isWalletCreated: false,
      metadata: {
        contextId,
        device: {
          ip: req.ip || req.connection.remoteAddress || 'unknown',
          userAgent: req.headers['user-agent'] || 'unknown'
        },
        flow: "self_registration"
      }
    };

    const result = await userCol.insertOne(newUser);
    const metadata = { mobile, contextId, userId: newUser.userId };
    const otpResult = await sendOTP('register', mobile, metadata);

    if (!otpResult.success) {
      await userCol.deleteOne({ _id: result.insertedId }); // rollback insert

      return res.status(502).json({
        statusCode: 502,
        success: false,
        error: "otp_failed",
        message: 'OTP service unavailable',
        retryAfter: '5 minutes',
        metadata: {
          contextId,
          providerError: otpResult.errorCode || "unknown",
          timestamp: now
        }
      });
    }

    // creating new wallet for this user.
    // const newWallet = await axios.post(`${config.walletUrl}/wallet/register`, { mobile, userId: newUser.userId, userType: 'user', eventType: 'register' })
    // if(!newWallet){
    //   return res.status(500).json({success: false, message: `Failed to create wallet for user: ${newUser.userId}`})
    // }
    // const dbEntry = await userCol.updateOne({ _id: result.insertedId }, {
    //   $set: {
    //     walletId: newWallet.data.data.walletId,
    //     walletBalance: newWallet.data.data.balance,
    //     updatedAt: getEpochTime()
    //   }
    // });
    // if(!dbEntry){
    //   return res.status(500).json({succes: false, message: `Failed to update user with wallet details: ${newUser.userId}`})
    // }
    return res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'OTP sent successfully',
      userId: newUser.userId,
      nextSteps: ['Verify OTP within 10 minutes'],
      isWalletCreated: newUser.isWalletCreated
    });

  } catch (err) {
    console.error('Error in register:', err);
    if (!res.headersSent) {
      return res.status(500).json({
        statusCode: 500,
        success: false,
        error: "internal_error",
        message: 'Internal server error, please try again later',
        metadata: {
          contextId,
          timestamp: getEpochTime(),
          errorDetails: err.message
        }
      });
    }
  }
}

export async function verifyOtp(req, res) {
  const contextId = req.headers['x-context-id'] || req.id || 'unknown-context';
  let db = null;

  try {
    const { userId, otp, intent = "verify" } = req.body;

    // Basic validation
    if (!userId || !otp) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "missing_fields",
        message: "Both userId and OTP are required",
        metadata: { contextId },
        nextSteps: ["Ensure you have registered", "Contact support if you need assistance"]
      });
    }

    db = await connectDB();
    const userCol = db.collection('users');

    const user = await userCol.findOne({ userId: userId });

    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "user_not_found",
        message: "No user found for the provided ID",
        metadata: { contextId },
        nextSteps: ["Ensure you have registered", "Contact support if you need assistance"]
      });
    }

    if (intent === "verify") {
      if (user.isVerified && user.isActive) {
        return res.status(400).json({
          statusCode: 400,
          success: false,
          error: "already_verified",
          message: "This user is already verified",
          metadata: { contextId },
          nextSteps: ["Log in to your account", "Contact support if you need assistance"]
        });
      }
    }

    // Verify OTP with Notifier Service
    const verifyResponse = await verifyOTP(user.mobile, otp);

    if (!verifyResponse?.success || !verifyResponse?.data?.success) {
      return res.status(401).json({
        statusCode: 401,
        success: false,
        error: "invalid_otp",
        message: verifyResponse?.data?.message || "OTP verification failed",
        metadata: {
          contextId,
          reason: "OTP does not match or expired"
        },
        nextSteps: ["Request a new OTP", "Contact support if issue persists"]
      });
    }

    // Update user document
    if (intent === "verify") {
      await userCol.updateOne(
        { userId },
        {
          $set: {
            isVerified: true,
            isActive: true,
            verifiedAt: getEpochTime(),
            updatedAt: getEpochTime()
          }
        }
      );
    }

    return res.status(200).json({
      statusCode: 200,
      success: true,
      message: "OTP verified successfully",
      metadata: { contextId },
      userId: user.userId,
      nextSteps: intent === "forgot_password" ? ["Reset your password"] : ["Set your password to complete registration"]
    });

  } catch (err) {
    console.error("OTP verify error:", err);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: "Failed to verify OTP due to server error",
      metadata: { contextId, details: err.message },
      nextSteps: ["Please try again later", "Contact support if issue persists"]
    });
  }
}

export async function setPassword(req, res) {
  const contextId = req.headers['x-context-id'] || req.id || 'unknown-context';
  try {
    const { userId, password, confirmPassword, intent = "set_password" } = req.body;

    // Basic Validation
    if (!userId || !password || !confirmPassword) {
      return res.status(400).json({
        success: false,
        error: "missing_fields",
        message: "User ID and both passwords are required",
        metadata: { contextId },
        nextSteps: ["Ensure you have registered", "Contact support if you need assistance"]
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: "password_mismatch",
        message: "Passwords do not match",
        metadata: { contextId },
        nextSteps: ["Ensure both passwords are the same", "Contact support if you need assistance"]
      });
    }

    // Password strength (basic example, adjust as needed)
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        error: "weak_password",
        message: "Password must be at least 6 characters",
        metadata: { contextId },
        nextSteps: ["Choose a stronger password", "Contact support if you need assistance"]
      });
    }

    const db = await connectDB();
    const users = db.collection('users');

    const user = await users.findOne({ userId: userId });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: "user_not_found",
        message: "Temporary user not found. Please register again.",
        metadata: { contextId },
        nextSteps: ["Register a new account", "Contact support if you need assistance"]
      });
    }

    if (intent === "set_password" && user.password) {
      return res.status(400).json({
        success: false,
        error: "already_verified",
        message: "User has already set a password",
        metadata: { contextId },
        nextSteps: ["Log in to your account"]
      });
    }

    // Hash the password
    const hashedPassword = await getHashedText(password);
    const refreshToken = generateRefreshToken({ userId });
    await users.updateOne(
      { userId: userId },
      {
        $set: {
          password: hashedPassword,
          refreshToken: refreshToken,
          isVerified: true,
          isActive: true,
          updatedAt: getEpochTime()
        }
      }
    );

    return res.status(200).json({
      success: true,
      message: intent === "forgot_password" ? "Password reset successfully. You can now log in." : "Password set successfully. You can now log in.",
      metadata: { contextId },
      nextSteps: ["Log in to your account"]
    });

  } catch (err) {
    console.error("Set password error:", err);
    return res.status(500).json({
      success: false,
      error: "internal_error",
      message: "Something went wrong while setting password",
      metadata: { contextId },
      nextSteps: ["Please try again later", "Contact support if issue persists"]
    });
  }
}

export async function login(req, res, next) {
  // initLog();
  // const fullUrl = `${req.protocol}://${req.headers.host}${req.originalUrl}`;
  // let apiname_with_trace_id = 'login' + '-' + req.tokenData?.userId;
  // global.logs.logObj.request = req;
  // global.logs.logObj.trace_id = apiname_with_trace_id;
  // global.logs.logObj.api_url = fullUrl;

  const contextId = req.headers['x-context-id'] || req.headers['x-request-id'] || req.id || 'unknown-context';
  try {
    // global.logs.writelog(req.method, ['request_body:', req.body], 'INFO')
    const { mobile, password } = req.body;

    // Validate input
    if (!mobile || !password) {
      return res.status(400).json({
        success: false,
        statusCode: 400,
        error: "missing_fields",
        message: "Mobile and password are required",
        metadata: {
          contextId,
          timestamp: getEpochTime()
        },
        nextSteps: ["Ensure you have registered", "Contact support if needed"]
      });
    }

    // Forward to auth-service
    const response = await axios.post(`${config.authUrl}/auth/login`, { mobile, password, userType: "user" });

    if (!response?.data?.success) {
      // global.logs.writelog(req.method, ['unauthenticate_response:', response], 'INFO')
      return res.status(401).json({
        success: false,
        statusCode: 401,
        error: "auth_failed",
        message: response?.data?.message || "Authentication failed",
        metadata: {
          contextId,
          timestamp: getEpochTime()
        },
        nextSteps: ["Retry login", "Reset your password if forgotten"]
      });
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: response.data.message || 'Login successful',
      accessToken: response.data.accessToken,
      refreshToken: response.data.refreshToken,
      metadata: {
        contextId,
        timestamp: getEpochTime()
      },
      user: response?.data?.user
    });

  } catch (err) {
    console.error('Login error:', err?.response?.data || err.message);

    // global.logs.writelog(req.method, ['Error:', err.stack], 'ERROR')
    return res.status(err?.response?.status || 500).json({
      success: false,
      error: "internal_error",
      message: err?.response?.data?.message || 'Internal server error',
      metadata: {
        contextId,
        timestamp: getEpochTime()
      }
    });
  }
}

export async function forgotPassword(req, res, next) {
  // try to store session in cookies as well which will be helpful in enpoints like these. 
  const contextId = req.headers['x-context-id'] || req.headers['x-request-id'] || req.id || 'unknown-context';
  try {
    const { mobile } = req.body;
    const db = await connectDB();
    const user = await db.collection('users').findOne({ mobile, isActive: true, isVerified: true });
    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        message: 'User not found',
        metadata: {
          contextId,
          timestamp: getEpochTime()
        },
        nextSteps: ['Ensure you have registered or sign up for a new account']
      });
    }

    const metadata = { mobile, contextId, userId: user?.userId.toString() }
    const otpResult = await sendOTP('forgot_password', mobile, metadata);

    if (!otpResult.success) {
      // Clean up unverified user record if OTP sending fails
      return res.status(502).json({ // 502 Bad Gateway for downstream failures
        statusCode: 502,
        success: false,
        error: "otp_failed",
        message: 'OTP service unavailable',
        retryAfter: '5 minutes',
        metadata: {
          contextId,
          providerError: otpResult.errorCode || "unknown",
          timestamp: getEpochTime()
        }
      });
    }
    return res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'OTP sent successfully',
      userId: user.userId,
      nextSteps: ['Verify OTP within 10 minutes']
    });
  } catch (err) {
    console.error('Error in forgot password:', err);
    // Only respond if headers are not already sent
    if (!res.headersSent) {
      return res.status(500).json({
        statusCode: 500,
        success: false,
        error: "internal_error",
        message: 'Internal server error, please try again later',
        metadata: {
          contextId,
          timestamp: getEpochTime(),
          errorDetails: err.message
        }
      });
    }
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { mobile, newPassword } = req.body;

    const db = await connectDB();
    const user = await db.collection('users').findOne({ mobile });
    if (!user) {
      return res.send(404).json({ message: `User not found` })
    }
    const hashedPassword = await getHashedText(newPassword);
    const result = await db.collection('users').updateOne(
      { mobile },
      { $set: { password: hashedPassword, updatedAt: new Date() } }
    );
    if (result.modifiedCount === 0) return res.status(404).json({ message: 'User not found or unchanged' });

    res.json({ message: 'Password reset successful' });
  } catch (err) {
    next(err);
  }
}

export async function getUserProfile(req, res, next) {
  try {
    const requesterUserId = req.tokenData?.userId;
    const contextId = req.contextId;
    if (!requesterUserId) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: 'User ID is required',
        metadata: {
          contextId,
          timestamp: getEpochTime()
        },
        nextStep: 'User must be logged in. Ensure the request includes a valid user token.'
      });
    }
    const db = await connectDB();
    const user = await db.collection('users').findOne({ userId: requesterUserId, isVerified: true, isActive: true });
    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: "User not found or inactive.",
        metadata: {
          contextId,
          timestamp: getEpochTime()
        },
        nextStep: "Please ensure the user is registered and active."
      });
    }
    res.status(200).json({ statusCode: 200, success: true, message: 'Logedin user details fetch successfully', data: user });
  } catch (error) {
    console.error('Error in get user:', error);

    // Only respond if headers are not already sent
    if (!res.headersSent) {
      return res.status(500).json({
        statusCode: 500,
        success: false,
        error: "internal_error",
        message: 'Internal server error, please try again later',
        metadata: {
          contextId,
          timestamp: getEpochTime(),
          errorDetails: err.message
        }
      });
    }
  }
}

export async function updateProfile(req, res) {
  const contextId = req.headers["x-context-id"] || req.headers["x-request-id"] || req.id || "unknown-context";

  try {
    let { personalDetails, contactDetails, identityInfo, addressMap = {}, email } = req.body;
    const userId = req?.tokenData?.userId;

    if (!userId) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: "User ID is required",
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const parseIfString = (val) => {
      if (typeof val === "string") {
        try {
          return JSON.parse(val);
        } catch {
          return {};
        }
      }
      return val || {};
    };

    personalDetails = parseIfString(personalDetails);
    contactDetails = parseIfString(contactDetails);
    identityInfo = parseIfString(identityInfo);
    addressMap = parseIfString(addressMap);

    if (!personalDetails || typeof personalDetails !== "object") {
      personalDetails = {};
    }

    if (email) {
      personalDetails.email = email;
    }

    const db = await connectDB();
    const usersCol = db.collection("users");

    const findQuery = { userId, isVerified: true, isActive: true };

    const user = await usersCol.findOne(findQuery, {
      projection: { password: 0, refreshToken: 0 }
    });

    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: "User not found or inactive.",
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const updateUserData = { updatedAt: getEpochTime() };

    if (personalDetails.fullName) {
      const parts = personalDetails.fullName.trim().split(" ");
      updateUserData.firstName = parts.shift() || null;
      updateUserData.lastName = parts.join(" ") || null;
    }

    if (Object.keys(personalDetails).length) {
      updateUserData.personalDetails = personalDetails;
    }
    if (Object.keys(contactDetails).length) {
      updateUserData.contactDetails = contactDetails;
    }
    if (Object.keys(identityInfo).length) {
      updateUserData.identityInfo = identityInfo;
    }

    if (req.files?.profileImage?.[0]) {
      const file = req.files.profileImage[0];
      const uploadResult = await uploadToCloudinary(file, "profile_images");
      updateUserData.profileImage = uploadResult.url;
    }

    if (Object.keys(addressMap).length > 0) {
      updateUserData.profileDetails = {
        ...(user.profileDetails || {}),
        addressMap
      };
    }

    await usersCol.updateOne(findQuery, { $set: updateUserData });

    return res.status(200).json({
      statusCode: 200,
      success: true,
      message: "Profile updated successfully",
      metadata: { contextId, timestamp: getEpochTime() }
    });
  } catch (error) {
    console.error("Error in update profile:", error);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: "Internal server error, please try again later",
      metadata: { contextId, timestamp: getEpochTime(), errorDetails: error.message }
    });
  }
}



export async function addEmergencyContact(req, res) {
  const contextId = req.headers['x-context-id'] || req.headers['x-request-id'] || req.id || 'unknown-context';

  try {
    const { name, phoneNumber, relationship } = req.body;
    const tokenUserId = req?.tokenData?.userId;

    if (!tokenUserId) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: 'Token user ID is required',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }


    if (!name || !phoneNumber || !relationship) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: 'Name, phone number, and relationship are required',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const db = await connectDB();
    const userCol = await db.collection('users').findOne({ userId: tokenUserId });
    if (!userCol) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: 'UserCol not found or not verified',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const emergencyContacts = userCol.emergencyContacts || [];


    const activeContacts = emergencyContacts.filter(contact => !contact.isDeleted);
    if (activeContacts.length >= 3) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "limit_exceeded",
        message: 'Maximum 3 emergency contacts allowed',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    // Check if phone number already exists
    const existingContact = emergencyContacts.find(contact =>
      contact.phoneNumber === phoneNumber && !contact.isDeleted
    );

    if (existingContact) {
      return res.status(409).json({
        statusCode: 409,
        success: false,
        error: "contact_exists",
        message: 'Emergency contact with this phone number already exists',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const newContact = {
      id: generateEmergencyId(),
      name: name.trim(),
      phoneNumber,
      relationship: relationship.trim(),
      isDeleted: false
    };

    // Add to emergency contacts array
    const result = await db.collection('users').updateOne(
      { userId: tokenUserId },
      {
        $push: { emergencyContacts: newContact },
        $set: { updatedAt: getEpochTime() }
      }
    );

    if (result.modifiedCount === 0) {
      return res.status(500).json({
        statusCode: 500,
        success: false,
        error: "update_failed",
        message: 'Failed to add emergency contact',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    return res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Emergency contact added successfully',
      data: {
        name: newContact.name,
        phoneNumber: newContact.phoneNumber,
        relationship: newContact.relationship
      },
      metadata: { contextId, timestamp: getEpochTime() }
    });

  } catch (error) {
    console.error('Error in addEmergencyContact:', error);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: 'Internal server error',
      metadata: { contextId, timestamp: getEpochTime(), errorDetails: error.message }
    });
  }
}

export async function getEmergencyContacts(req, res, next) {
  const contextId = req.headers['x-context-id'] || req.headers['x-request-id'] || req.id || 'unknown-context';

  try {
    const tokenUserId = req?.tokenData?.userId;

    if (!tokenUserId) {
      return res.status(401).json({
        statusCode: 401,
        success: false,
        error: "unauthorized",
        message: 'Token user authentication required',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const db = await connectDB();
    const userCol = db.collection('users');

    // Find user with emergency contacts
    const user = await userCol.findOne(
      { userId: tokenUserId, isVerified: true, isActive: true },
      { projection: { emergencyContacts: 1 } }
    );

    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: 'User not found or not verified',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const emergencyContacts = (user.emergencyContacts || []).filter(contact => !contact.isDeleted);

    return res.status(200).json({
      statusCode: 200,
      success: true,
      message: 'Emergency contacts retrieved successfully',
      data: {
        contacts: emergencyContacts,
        totalContacts: emergencyContacts.length,
        maxContacts: 3
      },
      metadata: { contextId, timestamp: getEpochTime() }
    });

  } catch (error) {
    console.error('Error in getEmergencyContacts:', error);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: 'Internal server error',
      metadata: { contextId, timestamp: getEpochTime(), errorDetails: error.message }
    });
  }
}

export async function updateEmergencyContact(req, res) {
  const contextId = req.headers['x-context-id'] || req.headers['x-request-id'] || req.id || 'unknown-context';
  try {
    const { contactId } = req.params;
    const { name, phoneNumber, relationship } = req.body;
    const tokenUserId = req?.tokenData?.userId;

    if (!tokenUserId) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: 'Token user ID is required',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    if (!contactId || !name || !phoneNumber || !relationship) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: 'Contact ID, name, phone number, and relationship are required',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const db = await connectDB();
    const user = await db.collection('users').findOne({ userId: tokenUserId });

    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: 'User not found',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const emergencyContacts = user.emergencyContacts || [];
    const contactIndex = emergencyContacts.findIndex(contact => contact.id === contactId);
    if (contactIndex === -1) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: 'Emergency contact not found',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    // Check for duplicate phone number in other contacts
    const duplicatePhone = emergencyContacts.some((contact, idx) =>
      idx.toString() !== contactId &&
      contact.phoneNumber === phoneNumber &&
      !contact.isDeleted
    );

    if (duplicatePhone) {
      return res.status(409).json({
        statusCode: 409,
        success: false,
        error: "conflict",
        message: 'Another contact with the same phone number already exists',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const result = await db.collection('users').updateOne(
      {
        userId: tokenUserId,
        'emergencyContacts.id': contactId,
        'emergencyContacts.isDeleted': { $ne: true }
      },
      {
        $set: {
          'emergencyContacts.$.name': name.trim(),
          'emergencyContacts.$.phoneNumber': phoneNumber,
          'emergencyContacts.$.relationship': relationship.trim(),
          updatedAt: getEpochTime()
        }
      }
    );


    if (result.modifiedCount === 0) {
      return res.status(500).json({
        statusCode: 500,
        success: false,
        error: "update_failed",
        message: 'Failed to update emergency contact',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    return res.status(200).json({
      statusCode: 200,
      success: true,
      message: 'Emergency contact updated successfully',
      metadata: { contextId, timestamp: getEpochTime() }
    });

  } catch (error) {
    console.error('Error in updateEmergencyContact:', error);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: 'Internal server error',
      metadata: { contextId, timestamp: getEpochTime(), errorDetails: error.message }
    });
  }
}


export async function deleteEmergencyContact(req, res, next) {
  const contextId = req.headers['x-context-id'] || req.headers['x-request-id'] || req.id || 'unknown-context';

  try {
    const { contactId } = req.params;
    const tokenUserId = req?.tokenData?.userId;

    if (!tokenUserId) {
      return res.status(403).json({
        statusCode: 403,
        success: false,
        error: "forbidden",
        message: 'Token user ID mismatch',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    if (!contactId) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: 'Contact ID is required',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const db = await connectDB();
    const userCol = db.collection('users');

    // Find user
    const user = await userCol.findOne({ userId: tokenUserId, isVerified: true, isActive: true });

    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: 'User not found or not verified',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    const emergencyContacts = user.emergencyContacts || [];

    // Find the contact to delete
    const contact = emergencyContacts.find(contact =>
      contact.id === contactId && !contact.isDeleted
    );

    if (!contact) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: 'Emergency contact not found',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    // Soft delete the contact
    const result = await userCol.updateOne(
      {
        userId: tokenUserId,
        'emergencyContacts.id': contactId,
        'emergencyContacts.isDeleted': false
      },
      {
        $set: {
          'emergencyContacts.$.isDeleted': true,
          'emergencyContacts.$.updatedAt': getEpochTime(),
          updatedAt: getEpochTime()
        }
      }
    );

    if (result.modifiedCount === 0) {
      return res.status(500).json({
        statusCode: 500,
        success: false,
        error: "delete_failed",
        message: 'Failed to delete emergency contact',
        metadata: { contextId, timestamp: getEpochTime() }
      });
    }

    return res.status(200).json({
      statusCode: 200,
      success: true,
      message: 'Emergency contact deleted successfully',
      data: {
        contactId,
        deletedAt: getEpochTime()
      },
      metadata: { contextId, timestamp: getEpochTime() }
    });

  } catch (error) {
    console.error('Error in deleteEmergencyContact:', error);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: 'Internal server error',
      metadata: { contextId, timestamp: getEpochTime(), errorDetails: error.message }
    });
  }
}


export async function getAllRelations(req, res) {
  try {
    const db = await connectDB();
    const relations = await db.collection('relations').find().toArray();

    res.status(200).json({
      statusCode: 200,
      success: true,
      data: relations
    });
  } catch (error) {
    console.error("Error fetching relations:", error);
    res.status(500).json({
      statusCode: 500,
      success: false,
      message: "Internal Server Error"
    });
  }
}

export async function addUserReview(req, res) {
  try {
    const db = await connectDB();
    const { rideId, driverId, userId, driverRating } = req.body;

    if (!rideId || !driverId || !userId || !driverRating) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    const updateData = {
      $set: {
        driverId,
        userId,
        reviewBy: "user",
        driverRating: {
          behavior: driverRating.behavior,
          vehicleCondition: driverRating.vehicleCondition,
          drivingQuality: driverRating.drivingQuality,
          punctuality: driverRating.punctuality,
          overallExperience: driverRating.overallExperience,
          comment: driverRating.comment || ''
        },
        createdAt: getEpochTime()
      }
    };

    const result = await db.collection('reviews').updateOne(
      { rideId },
      updateData,
      { upsert: true }
    );

    res.status(200).json({ success: true, message: 'Driver rating by user saved successfully', result });
  } catch (error) {
    console.error('Error saving driver rating by user:', error);
    res.status(500).json({ success: false, message: 'Internal Server Error', error });
  }
}

export async function addUserTripReview(req, res) {
  try {
    const db = await connectDB();
    const { rideId, tripRating } = req.body;

    if (!rideId || !tripRating) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    const updateData = {
      $set: {
        reviewBy: "user",
        tripRating: {
          safety: tripRating.safety,
          comfort: tripRating.comfort,
          pricing: tripRating.pricing,
          hygiene: tripRating.hygiene,
          booking: tripRating.booking,
          comment: tripRating.comment || ''
        },
        createdAt: getEpochTime()
      }
    };

    const result = await db.collection('reviews').updateOne(
      { rideId },
      updateData,
      { upsert: true }
    );

    res.status(200).json({ success: true, message: 'Trip review by user saved successfully', result });
  } catch (error) {
    console.error('Error saving user trip review:', error);
    res.status(500).json({ success: false, message: 'Internal Server Error', error });
  }
}

export async function sendDeleteProfileOTP(req, res) {
  const contextId = req.headers["x-context-id"] || req.headers["x-request-id"] || req.id || "unknown-context";

  try {
    const userId = req?.tokenData?.userId?.trim();
    if (!userId) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: "User ID is required",
        metadata: { contextId, timestamp: getEpochTime() },
      });
    }

    const db = await connectDB();
    const usersCol = db.collection("users");

    const user = await usersCol.findOne({ userId });
    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: "User not found.",
        metadata: { contextId, timestamp: getEpochTime() },
      });
    }

    const cooldown = 300;

    const secondsSinceLastOTP =
      getEpochTime() - (user.lastOTPSentAt || 0);

    if (secondsSinceLastOTP < cooldown) {
      return res.status(429).json({
        success: false,
        error: "rate_limited",
        message: `Please wait ${cooldown} seconds before requesting another OTP`,
        metadata: {
          contextId,
          retryAfter: cooldown - secondsSinceLastOTP,
        },
      });
    }

    await usersCol.updateOne(
      { _id: user._id },
      {
        $set: {
          lastOTPSentAt: getEpochTime(),
          updatedAt: getEpochTime(),
        },
      }
    );

    const metadata = { mobile: user.mobile, contextId, userId: user.userId };
    const otpResult = await sendOTP("account_deleted", user.mobile, metadata);

    if (!otpResult.success) {
      return res.status(502).json({
        statusCode: 502,
        success: false,
        error: "otp_failed",
        message: "Failed to send OTP for profile deletion",
        metadata: {
          contextId,
          providerError: otpResult.errorCode || "unknown",
        },
      });
    }

    return res.status(200).json({
      statusCode: 200,
      success: true,
      message: "OTP sent successfully. Please verify to proceed with deletion.",
      metadata: { contextId },
    });
  } catch (error) {
    console.error("Error in sendDeleteProfileOTP:", error);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: "Internal server error",
      metadata: {
        contextId,
        timestamp: getEpochTime(),
        errorDetails: error.message,
      },
    });
  }
}

export async function verifyAndDeleteProfile(req, res) {
  const contextId = req.headers["x-context-id"] || req.headers["x-request-id"] || req.id || "unknown-context";

  try {
    const userId = req?.tokenData?.userId?.trim();
    const { otp } = req.body;

    if (!userId || !otp) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: "User ID and OTP are required",
        metadata: { contextId, timestamp: getEpochTime() },
      });
    }

    const db = await connectDB();
    const usersCol = db.collection("users");

    const user = await usersCol.findOne({ userId });
    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: "User not found.",
        metadata: { contextId, timestamp: getEpochTime() },
      });
    }

    const verifyResponse = await verifyOTP(user.mobile, otp);
    if (!verifyResponse?.success || !verifyResponse?.data?.success) {
      return res.status(401).json({
        statusCode: 401,
        success: false,
        error: "invalid_otp",
        message: verifyResponse?.data?.message || "OTP verification failed",
        metadata: {
          contextId,
          reason: "OTP does not match or expired",
        },
      });
    }

    await usersCol.updateOne(
      { userId },
      {
        $set: {
          isDeleted: true,
          isActive: false,
          deletedAt: getEpochTime(),
          updatedAt: getEpochTime(),
        },
      }
    );

    return res.status(200).json({
      statusCode: 200,
      success: true,
      message: "User profile deleted successfully",
      metadata: { contextId, timestamp: getEpochTime() },
      data: { userId, isDeleted: true },
    });
  } catch (error) {
    console.error("Error in verifyAndDeleteProfile:", error);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: "Internal server error",
      metadata: {
        contextId,
        timestamp: getEpochTime(),
        errorDetails: error.message,
      },
    });
  }
}

export async function sendDeactivateAccountOTP(req, res) {
  const contextId = req.headers["x-context-id"] || req.headers["x-request-id"] || req.id || "unknown-context";

  try {
    const userId = req?.tokenData?.userId?.trim();
    if (!userId) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: "User ID is required",
        metadata: { contextId, timestamp: getEpochTime() },
      });
    }

    const db = await connectDB();
    const usersCol = db.collection("users");

    const user = await usersCol.findOne({ userId });
    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: "User not found.",
        metadata: { contextId, timestamp: getEpochTime() },
      });
    }


    const cooldown = 300;

    if (secondsSinceLastOTP < cooldown) {
      return res.status(429).json({
        success: false,
        error: "rate_limited",
        message: `Please wait ${cooldown} seconds before requesting another OTP`,
        metadata: {
          contextId,
          retryAfter: cooldown - secondsSinceLastOTP,
        },
      });
    }

    await usersCol.updateOne(
      { _id: user._id },
      {
        $set: {
          lastOTPSentAt: getEpochTime(),
          updatedAt: getEpochTime(),
        },
      }
    );

    const metadata = { mobile: user.mobile, contextId, userId: user.userId };
    const otpResult = await sendOTP("account_deactivated", user.mobile, metadata);

    if (!otpResult.success) {
      return res.status(502).json({
        statusCode: 502,
        success: false,
        error: "otp_failed",
        message: "Failed to send OTP for account deactivation",
        metadata: {
          contextId,
          providerError: otpResult.errorCode || "unknown",
        },
      });
    }

    return res.status(200).json({
      statusCode: 200,
      success: true,
      message: "OTP sent successfully. Please verify to proceed with deactivation.",
      metadata: { contextId },
    });
  } catch (error) {
    console.error("Error in sendDeactivateAccountOTP:", error);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: "Internal server error",
      metadata: {
        contextId,
        timestamp: getEpochTime(),
        errorDetails: error.message,
      },
    });
  }
}

export async function verifyAndDeactivateAccount(req, res) {
  const contextId = req.headers["x-context-id"] || req.headers["x-request-id"] || req.id || "unknown-context";

  try {
    const userId = req?.tokenData?.userId?.trim();
    const { otp } = req.body;

    if (!userId || !otp) {
      return res.status(400).json({
        statusCode: 400,
        success: false,
        error: "bad_request",
        message: "User ID and OTP are required",
        metadata: { contextId, timestamp: getEpochTime() },
      });
    }

    const db = await connectDB();
    const usersCol = db.collection("users");

    const user = await usersCol.findOne({ userId });
    if (!user) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        error: "not_found",
        message: "User not found.",
        metadata: { contextId, timestamp: getEpochTime() },
      });
    }

    const verifyResponse = await verifyOTP(user.mobile, otp);
    if (!verifyResponse?.success || !verifyResponse?.data?.success) {
      return res.status(401).json({
        statusCode: 401,
        success: false,
        error: "invalid_otp",
        message: verifyResponse?.data?.message || "OTP verification failed",
        metadata: {
          contextId,
          reason: "OTP does not match or expired",
        },
      });
    }

    await usersCol.updateOne(
      { userId },
      {
        $set: {
          isActive: false,
          deactivatedAt: getEpochTime(),
          updatedAt: getEpochTime(),
        },
      }
    );

    return res.status(200).json({
      statusCode: 200,
      success: true,
      message: "Account deactivated successfully",
      metadata: { contextId, timestamp: getEpochTime() },
      data: { userId, isActive: false },
    });
  } catch (error) {
    console.error("Error in verifyAndDeactivateAccount:", error);
    return res.status(500).json({
      statusCode: 500,
      success: false,
      error: "internal_error",
      message: "Internal server error",
      metadata: {
        contextId,
        timestamp: getEpochTime(),
        errorDetails: error.message,
      },
    });
  }
}
