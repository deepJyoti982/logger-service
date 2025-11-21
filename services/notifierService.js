import axios from 'axios';
import config from '../config/env.js';

export async function sendOTP(purpose, mobile, metadata) {
  try {
    const url = `${config.notifierUrl}/otp/send`;
    const response = await axios.post(url, {
      eventType: purpose,
      recipient: mobile,
      metadata
    });
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error('Error sending OTP:', error.message);
    return {
      success: false,
      errorCode: error.response?.status || 500,
      message: error.response?.data?.message || 'Failed to send OTP'
    };
  }
}

export async function verifyOTP(mobile, otp) {
  try {
    const url = `${config.notifierUrl}/otp/verify`;
    const response = await axios.post(url, {
      recipient: mobile,
      code: otp
    });

    if (response && response.data && response.data.success) {
      return {
        success: true,
        data: response.data
      };
    } else {
      return {
        success: false,
        message: response?.data?.message || 'Unexpected response from OTP service'
      };
    }
  } catch (error) {
    console.error('Error verifying OTP:', error.message);
    return {
      success: false,
      errorCode: error.response?.status || 500,
      message: error.response?.data?.message || 'Failed to verify OTP'
    };
  }
}
