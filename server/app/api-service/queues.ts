import {
  QUEUE_NAMES,
  createQueueClient,
  type RagJobData,
  type ReviewJobData,
} from '../../package/queue';

export const ragQueue = createQueueClient<RagJobData>(QUEUE_NAMES.rag);
export const reviewQueue = createQueueClient<ReviewJobData>(QUEUE_NAMES.review);
