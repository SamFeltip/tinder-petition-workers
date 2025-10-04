import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import { Env } from './env';

export class ImageQueue extends DurableObject<Env> {
	private inProgress: Set<string> = new Set();

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
	}

	async fetch(req: Request) {
		const url = new URL(req.url);
		if (url.pathname === '/generate') {
			const { id } = await req.json<{ id: string }>();
			return this.handleGenerate(id);
		}

		return new Response('Not found', { status: 404 });
	}

	private async handleGenerate(id: string): Promise<Response> {
		// Already processing this id?
		if (this.inProgress.has(id)) {
			return new Response('already pending');
		}

		this.inProgress.add(id);

		const existing = await this.env.IMAGES_BUCKET.head(`${id}.png`);
		if (existing) {
			this.inProgress.delete(id);
			return new Response('already exists');
		}

		// Fetch metadata

		let title;
		try {
			title = await getPetitionTitle(id);
		} catch (err) {
			return new Response('petition fetch failed', { status: 500 });
		}

		// Generate image
		const aiResp = await fetch(`${this.env.HOST_IMAGE_GEN}/generate`, {
			method: 'POST',
			body: JSON.stringify({ prompt: title }),
			headers: { 'Content-Type': 'application/json' },
		});
		const arrayBuffer = await aiResp.arrayBuffer();

		// Store in R2
		const url = `${id}.png`;
		await this.env.IMAGES_BUCKET.put(url, arrayBuffer);

		this.inProgress.delete(id);

		// Notify WebSocket DO
		// const roomId = this.env.IMAGE_REQUESTS_DO.idFromName(id);
		// const room = this.env.IMAGE_REQUESTS_DO.get(roomId);
		const stub = this.env.IMAGE_REQUESTS_DO.idFromName('id');
		const room = this.env.IMAGE_REQUESTS_DO.get(stub);
		return await room.handleNotify(id, url);

		// await room.handleNotify();

		// await room.fetch('/notify', {
		// 	method: 'POST',
		// 	body: JSON.stringify({
		// 		id,
		// 		url: `${this.env.HOST_IMAGE_BUCKET}/${id}.png`,
		// 	}),
		// });

		return new Response('ok');
	}
}

async function getPetitionTitle(petitionId: string): Promise<string> {
	const petitionResponse = await fetch(`https://petition.parliament.uk/petitions/${petitionId}.json`, { method: 'GET' });

	if (!petitionResponse.ok) throw new Error('Failed to fetch petition');

	const data = await petitionResponse.json<{ data: { attributes: { action: string } } }>();

	return data?.data?.attributes?.action;
}
