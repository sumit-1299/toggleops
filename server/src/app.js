import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import env from './config/env.js';
import verifyOrigin from './middleware/verifyOrigin.js';
import healthRoutes, { readinessHandler } from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import projectRoutes from './routes/project.routes.js';
import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  }),
);

app.use(cookieParser());
app.use(verifyOrigin);
app.use(express.json({ limit: '100kb' }));

// API routes
app.use('/api/v1/health', healthRoutes);
app.get('/api/v1/ready', readinessHandler);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/projects', projectRoutes);

// Handle unmatched routes
app.use(notFound);

// Centralized error handling
app.use(errorHandler);

export default app;
