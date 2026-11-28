import { Router } from 'express';
import { getStats } from '../controllers/stats.controller';
import { listRepos, getRepo, indexRepo, deleteRepo } from '../controllers/repos.controller';
import { listReviews, getReview, createReview } from '../controllers/reviews.controller';
import { getInstall } from '../controllers/install.controller';
import { getHealth } from '../controllers/health.controller';
import { getJob } from '../controllers/jobs.controller';
import { chat } from '../controllers/chat.controller';
import { getDependencies, listSymbols } from '../controllers/dependencies.controller';
import { apiRateLimiter, requireApiAuth } from '../middleware/auth';

export const apiRouter = Router();

apiRouter.use(apiRateLimiter);

// Public system health & install URL
apiRouter.get('/health', getHealth);
apiRouter.get('/install-url', getInstall);

// Protected API endpoints
apiRouter.get('/stats', requireApiAuth, getStats);

// Repositories: list / dashboard-triggered indexing / detail / delete
apiRouter.get('/repos', requireApiAuth, listRepos);
apiRouter.post('/repos/index', requireApiAuth, indexRepo);
apiRouter.get('/repos/:id', requireApiAuth, getRepo);
apiRouter.delete('/repos/:id', requireApiAuth, deleteRepo);

// PR reviews: history / detail / dashboard-triggered review
apiRouter.get('/reviews', requireApiAuth, listReviews);
apiRouter.post('/reviews', requireApiAuth, createReview);
apiRouter.get('/reviews/:id', requireApiAuth, getReview);

// Background job status (rag | review), codebase chat, dependency lookup
apiRouter.get('/jobs/:queue/:id', requireApiAuth, getJob);
apiRouter.post('/chat', requireApiAuth, chat);
apiRouter.get('/dependencies/symbols', requireApiAuth, listSymbols);
apiRouter.get('/dependencies', requireApiAuth, getDependencies);
