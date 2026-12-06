import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import env from './config/env.js';
import requestLogger from './middlewares/requestLogger.js';
import errorHandler, { AppError } from './middlewares/errorHandler.js';
import systemRouter from './routes/system.js';
import authRouter from './routes/auth.js';
import userRouter from './routes/user.js';
import resumeRouter from './routes/resume.js';
import skillsRouter from './routes/skills.js';
import careerRouter from './routes/career.js';
import readinessRouter from './routes/readiness.js';
import recommendationsRouter from './routes/recommendations.js';
import roadmapRouter from './routes/roadmap.js';
import projectsRouter from './routes/projects.js';
import portfolioRouter from './routes/portfolio.js';
import activityRouter from './routes/activity.js';
import learningResourcesRouter from './routes/learningResources.js';
import analyticsRouter from './routes/analytics.js';
import conversationRouter from './routes/conversation.js';
import opportunitiesRouter from './routes/opportunities.js';
import interviewRouter from './routes/interview.js';
import orchestratorRouter from './routes/orchestrator.js';
import marketRouter from './routes/market.js';
import applicationsRouter from './routes/applications.js';
import examsRouter from './routes/exams.js';
import careerDomainsRouter from './routes/careerDomains.js';
import languagesRouter from './routes/languages.js';
import employerRouter from './routes/employer.js';
import aiObservabilityRouter from './routes/aiObservability.js';

const app = express();

// Behind the bundled nginx proxy in production, trust one hop so rate limiting and
// request logs see the real client address instead of the proxy's.
if (env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

const allowedOrigins = [
  env.FRONTEND_URL,
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
];

// Security and Hardening Middlewares
app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps or curl) or if origin is in whitelist
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        // A refusal, not a server fault: 403 with a stable code (it used to surface as a 500)
        callback(new AppError('CORS policy does not allow access from this origin.', 403, 'ORIGIN_NOT_ALLOWED'));
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate Limiting
// 1000 requests per IP per 15 minutes unless API_RATE_LIMIT_MAX says otherwise. The automated
// suites raise it: they send several thousand requests from one address in a few minutes.
const configuredApiLimit = Number(process.env.API_RATE_LIMIT_MAX);
export const API_RATE_LIMIT_MAX = Number.isInteger(configuredApiLimit) && configuredApiLimit > 0 ? configuredApiLimit : 1000;
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: API_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests from this IP, please try again after 15 minutes' },
});
app.use('/api/', apiLimiter);
app.use(requestLogger);

// Status page, health check and API index (controllers/SystemController.ts)
app.use(systemRouter);

// API Route Registrations
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/users', userRouter);
app.use('/api/v1/resumes', resumeRouter);
app.use('/api/v1/skills', skillsRouter);
app.use('/api/v1/careers', careerRouter);
app.use('/api/v1/readiness', readinessRouter);
app.use('/api/v1/recommendations', recommendationsRouter);
app.use('/api/v1/roadmap', roadmapRouter);
app.use('/api/v1/projects', projectsRouter);
app.use('/api/v1/portfolio', portfolioRouter);
app.use('/api/v1/activity', activityRouter);
app.use('/api/v1/learning-resources', learningResourcesRouter);
app.use('/api/v1/analytics', analyticsRouter);
app.use('/api/v1/ai', conversationRouter);
app.use('/api/v1/opportunities', opportunitiesRouter);
app.use('/api/v1/interviews', interviewRouter);
app.use('/api/v1/orchestrator', orchestratorRouter);
app.use('/api/v1/market', marketRouter);
app.use('/api/v1/applications', applicationsRouter);
app.use('/api/v1/exams', examsRouter);
app.use('/api/v1/career-domains', careerDomainsRouter);
app.use('/api/v1/languages', languagesRouter);
app.use('/api/v1/employer', employerRouter);
app.use('/api/v1/ai-observability', aiObservabilityRouter);

// Error handling middleware
app.use(errorHandler);

export default app;
