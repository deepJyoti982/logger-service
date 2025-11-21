import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import userRoutes from './routes/userRoutes.js';
import bannerRoutes from './routes/bannerRoutes.js';
import branchRoutes from './routes/branchRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';
import winston from './config/winston.js';
import env from './config/env.js';


const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

global.CONFIG = env;
global.logs = new winston(global.CONFIG.LOGGER_SETTINGS);


app.use('/', userRoutes);
app.use('/', bannerRoutes);
app.use('/', branchRoutes)
app.use(errorHandler);
// Root route
app.get('/ping', (req, res) => res.status(200).send('pong'));
app.get('/', (req, res) => {
  res.status(200).send('✅ GARI APP API User service is up and running');
});
export default app;
