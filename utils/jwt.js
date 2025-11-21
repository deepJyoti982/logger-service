import jwt from 'jsonwebtoken';
import config from '../config/env.js';

export function generateAccessToken(payload, expiresIn = '24h') {
  return jwt.sign(payload, config.jwtSecret, { expiresIn });
}
export function generateRefreshToken(payload, expiresIn = '7d') {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: expiresIn });
}