// import { ImageRequests } from './image_requests_do';
import { ImageQueue } from './image_queue_do';
import { ImageGenerator } from './image_generator';
import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import { Env } from './env';
import { ImageRequests } from './image_requests_do';

export default {
	async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		console.log('request');
		if (req.headers.get('Upgrade') !== 'websocket') {
			return new Response('Worker expected Upgrade: websocket', {
				status: 426,
			});
		}

		if (req.method !== 'GET') {
			return new Response('Worker expected GET method', {
				status: 400,
			});
		}

		const url = new URL(req.url);
		const id = url.searchParams.get('id');
		if (!id) {
			return new Response('Missing id', { status: 400 });
		}

		// const stub = env.IMAGE_REQUESTS_DO.getByName('id');
		const reqStub = env.IMAGE_REQUESTS_DO.idFromName(`img-req-${id}`);
		const room = env.IMAGE_REQUESTS_DO.get(reqStub);
		// add connection
		// console.log('[index] returning websocket client');

		const queueStub = env.IMAGE_QUEUE_DO.idFromName(`img-queue`);
		const queueRoom = env.IMAGE_REQUESTS_DO.get(reqStub);
		console.log('[index] requesting image generation');
		queueRoom.fetch(new Request('/generate', { method: 'POST', body: JSON.stringify({ id }) }));

		return room.fetch(req);
	},
};

export { ImageRequests, ImageQueue, ImageGenerator };
