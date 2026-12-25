import express from 'express';
import helmet from 'helmet';
import cors from 'cors';

import env from './config/env.js';
import healthRoutes, { readinessHandler } from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: env.CLIENT_URL,
  }),
);

app.use(express.json({ limit: '100kb' }));

// API routes
app.use('/api/v1/health', healthRoutes);
app.get('/api/v1/ready', readinessHandler);
app.use('/api/v1/auth', authRoutes);

// Handle unmatched routes
app.use(notFound);

// Centralized error handling
app.use(errorHandler);

export default app;
