import { Router } from 'express';
import { getStats } from '../controllers/stats.controller';
import { listRepos, getRepo, indexRepo, deleteRepo } from '../controllers/repos.controller';
import { listReviews, getReview, createReview } from '../controllers/reviews.controller';
import { getInstall } from '../controllers/install.controller';
import { getHealth } from '../controllers/health.controller';
import { getJob } from '../controllers/jobs.controller';
import { chat } from '../controllers/chat.controller';
import { getDependencies, getHotspots, listSymbols } from '../controllers/dependencies.controller';
import { getDynamicSuggestions } from '../controllers/suggestions.controller';
import { apiRateLimiter, optionalClerkMiddleware, requireApiAuth } from '../middleware/auth';

export const apiRouter = Router();

apiRouter.use(optionalClerkMiddleware);
apiRouter.use(apiRateLimiter);

// Public system health & install URL
apiRouter.get('/health', getHealth);
apiRouter.get('/install-url', getInstall);

// Read-only + Public Demo Sandbox endpoints (tenant-scoped when signed in, demo-only when anonymous)
apiRouter.get('/stats', getStats);
apiRouter.get('/repos', listRepos);
apiRouter.get('/repos/:id', getRepo);
apiRouter.get('/reviews', listReviews);
apiRouter.get('/reviews/:id', getReview);
apiRouter.post('/chat', chat);
apiRouter.get('/dependencies/symbols', listSymbols);
apiRouter.get('/dependencies/hotspots', getHotspots);
apiRouter.get('/dependencies', getDependencies);
apiRouter.get('/suggestions', getDynamicSuggestions);

// Mutating / private endpoints (require authenticated Clerk session when configured)
apiRouter.post('/repos/index', requireApiAuth, indexRepo);
apiRouter.delete('/repos/:id', requireApiAuth, deleteRepo);
apiRouter.post('/reviews', requireApiAuth, createReview);
apiRouter.get('/jobs/:queue/:id', requireApiAuth, getJob);
