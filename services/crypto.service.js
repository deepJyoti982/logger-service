import bcrypt from 'bcrypt';
import CryptoJS from 'crypto-js';
import config from '../config/env.js';

const secret = config.CRYPTO_SECRET_KEY || 'secret';

export const getHashedText = async (plainText) => {
	return await bcrypt.hash(plainText, 10);
}

export const compareHash = async (plainText, hash) => {
	return await bcrypt.compare(plainText, hash);
}

export const generateSalt = async () => {
	return await bcrypt.genSalt();
}

export const encryptData = (message, key = '') => {
	let keyArray = CryptoJS.enc.Utf8.parse(key !== '' ? key : secret);
	return CryptoJS.AES.encrypt(message, keyArray, { mode: CryptoJS.mode.ECB }).toString();
}

export const decryptData = (cipher, key = '') => {
	let keyArray = CryptoJS.enc.Utf8.parse(key !== '' ? key : secret);
	let bytes = CryptoJS.AES.decrypt(cipher.toString(), keyArray, { mode: CryptoJS.mode.ECB });
	let originalText = bytes.toString(CryptoJS.enc.Utf8);
	return originalText;
}