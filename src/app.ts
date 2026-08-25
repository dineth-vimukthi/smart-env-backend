import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { allowedOrigins, env } from './config/env';
import { checkDatabase } from './config/database';
import { mqttService } from './services/mqtt.service';
import { apiRateLimit } from './middleware/rateLimit.middleware';
import { errorHandler } from './middleware/error.middleware';
import { notFound } from './middleware/notFound.middleware';
import { apiRouter } from './routes';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || (env.NODE_ENV !== 'production' && origin === 'http://localhost:3000')) callback(null, true);
    else callback(new Error('Origin is not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '256kb' }));
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use('/api', apiRateLimit);

app.get('/health', async (_request, response) => {
  const database = await checkDatabase();
  const mqtt = mqttService.connected;
  response.status(database ? 200 : 503).json({
    success: database,
    status: database ? (mqtt ? 'healthy' : 'degraded') : 'unhealthy',
    timestamp: new Date().toISOString(),
    services: { database: database ? 'connected' : 'disconnected', mqtt: mqtt ? 'connected' : 'disconnected' },
  });
});
app.use('/api/v1', apiRouter);
app.use(notFound);
app.use(errorHandler);
