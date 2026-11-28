import { Queue } from 'bullmq';
import {
  DEFAULT_QUEUE_JOB_OPTIONS,
  QUEUE_NAMES,
  createRedisConnection,
  type RagJobData,
  type ReviewJobData,
} from '../../package/queue';

const connection = createRedisConnection(false);

export const ragQueue = new Queue<RagJobData>(QUEUE_NAMES.rag, {
  connection,
  defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS,
});
export const reviewQueue = new Queue<ReviewJobData>(QUEUE_NAMES.review, {
  connection,
  defaultJobOptions: DEFAULT_QUEUE_JOB_OPTIONS,
});
