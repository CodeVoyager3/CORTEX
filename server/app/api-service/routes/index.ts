import { Router } from 'express';
import { getStats } from '../controllers/stats.controller';
import { listRepos, getRepo, indexRepo, deleteRepo } from '../controllers/repos.controller';
import { listPulls } from '../controllers/pulls.controller';
import { listFindings, listReviews, getReview, createReview } from '../controllers/reviews.controller';
import { getInstall, syncInstall } from '../controllers/install.controller';
import { getUsage } from '../controllers/usage.controller';
import { cancel, confirm, getPlans, subscribe } from '../controllers/billing.controller';
import { getHealth } from '../controllers/health.controller';
import { getReady, getUptime } from '../controllers/uptime.controller';
import { getJob } from '../controllers/jobs.controller';
import { getDependencies, getHotspots, listSymbols } from '../controllers/dependencies.controller';
import { finishLogin, getMe, logout, startLogin } from '../controllers/auth.controller';
import { apiRateLimiter, attachGithubAccess, attachSession, requireApiAuth } from '../middleware/auth';

export const apiRouter = Router();

apiRouter.use(attachSession);
apiRouter.use(apiRateLimiter);

// Sign-in (no GitHub access lookup needed)
apiRouter.get('/auth/login', startLogin);
apiRouter.get('/auth/callback', finishLogin);
apiRouter.post('/auth/logout', logout);
apiRouter.get('/me', getMe);
apiRouter.get('/plans', getPlans);
apiRouter.get('/uptime', getUptime);
apiRouter.get('/ready', getReady);

apiRouter.use(attachGithubAccess);

// Public system health & install URL
apiRouter.get('/health', getHealth);
apiRouter.get('/install-url', getInstall);

// Read-only + Public Demo Sandbox endpoints (tenant-scoped when signed in, demo-only when anonymous)
apiRouter.get('/stats', getStats);
apiRouter.get('/repos', listRepos);
apiRouter.get('/repos/:id', getRepo);
apiRouter.get('/pulls', listPulls);
apiRouter.get('/findings', listFindings);
apiRouter.get('/reviews', listReviews);
apiRouter.get('/reviews/:id', getReview);
apiRouter.get('/dependencies/symbols', listSymbols);
apiRouter.get('/dependencies/hotspots', getHotspots);
apiRouter.get('/dependencies', getDependencies);

// Mutating / private endpoints (require a signed-in user)
apiRouter.get('/usage', requireApiAuth, getUsage);
apiRouter.post('/billing/subscribe', requireApiAuth, subscribe);
apiRouter.post('/billing/confirm', requireApiAuth, confirm);
apiRouter.post('/billing/cancel', requireApiAuth, cancel);
apiRouter.post('/installations/sync', requireApiAuth, syncInstall);
apiRouter.post('/repos/index', requireApiAuth, indexRepo);
apiRouter.delete('/repos/:id', requireApiAuth, deleteRepo);
apiRouter.post('/reviews', requireApiAuth, createReview);
apiRouter.get('/jobs/:queue/:id', requireApiAuth, getJob);
