import {
  QUEUE_NAMES,
  createQueueClient,
  type IndexJobData,
  type ReviewJobData,
} from '../../package/queue';

export const indexQueue = createQueueClient<IndexJobData>(QUEUE_NAMES.index);
export const reviewQueue = createQueueClient<ReviewJobData>(QUEUE_NAMES.review);
