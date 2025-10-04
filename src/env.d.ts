import { ImageQueue } from './image_queue_do';
import { ImageRequests } from './image_requests_do';

export type Env = {
	AI: Ai;
	IMAGES_BUCKET: R2Bucket;
	// durable objects
	IMAGE_QUEUE_DO: DurableObjectNamespace<ImageQueue>;
	IMAGE_REQUESTS_DO: DurableObjectNamespace<ImageRequests>;
	// env variables

	HOST_IMAGE_GEN: string;
	HOST_IMAGE_BUCKET: string;
	HOST_IMAGE_QUEUE: string;
};
