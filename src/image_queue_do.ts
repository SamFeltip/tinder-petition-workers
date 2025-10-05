import { DurableObject } from 'cloudflare:workers';
// import { Env } from './env';

// export class ImageQueue extends DurableObject<Env> {

export default {
	async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		console.log('[image_queue_do] request');
		// const stub = env.IMAGE_REQUESTS_DO.getByName('id');
		// const { id } = await req.json<{ id: string }>();
		const url = new URL(req.url);
		const id = url.searchParams.get('id');
		if (!id) {
			return new Response('Missing id', { status: 400 });
		}

		console.log('[image_queue_do] getting image requestor DO', id);

		return this.handleGenerate(id, env);
	},

	async handleGenerate(id: string, env: Env): Promise<Response> {
		console.log('[image_queue_do] handleGenerate', id);

		const promptKey = encodeURIComponent(id.replace(/\s+/g, '-').toLowerCase());
		const url = `${promptKey}.png`;

		console.log('[image_queue_do] checking existing image', id);
		const existing = await env.IMAGES_BUCKET.head(url);
		if (existing) {
			console.log('[image_queue_do] image already exists', id);

			const img = await env.IMAGES_BUCKET.get(url);
			if (!img || !img.body) {
				console.error('[image_queue_do] image missing body', id);
				return new Response('image missing body', { status: 500 });
			}

			console.log('[image_queue_do] returning existing image', id);
			return new Response(img.body, {
				headers: {
					'content-type': 'image/png',
				},
			});
		} else {
			console.log('[image_queue_do] image does not exist, generating', id);
		}

		// Fetch metadata

		let title;
		try {
			title = await getPetitionTitle(id);
		} catch (err) {
			console.error('[image_queue_do] petition fetch failed', err);
			return new Response('petition fetch failed', { status: 500 });
		}

		console.log('[image_queue_do] generating image for petition', id, title);

		// Generate image
		const aiResponse = await env.AI.run('@cf/stabilityai/stable-diffusion-xl-base-1.0', {
			prompt: `a single textless eye-catching pdf colour print poster for the following petition: ${title.substring(0, 50)}`,
			negative_prompt: 'words, text, border, frame, logos, painting, busy, poor quality, old fashioned',
			height: 1024,
			width: 768,
		});

		console.log('[image_queue_do] image generated, reading', id);

		// response is read so a content-length can be calculated for R2
		const fullResponse = new Response(aiResponse);
		const imageData = await fullResponse.arrayBuffer();
		const imageBytes = new Uint8Array(imageData);

		console.log('[image_queue_do] image read, storing', id);

		// Store in R2
		await env.IMAGES_BUCKET.put(url, imageBytes, {
			httpMetadata: { contentType: 'image/png' },
		});

		console.log('[image_queue_do] notifying image requestor', id, url);

		return new Response(imageBytes, {
			headers: {
				'content-type': 'image/png',
			},
		});
	},
};

async function getPetitionTitle(petitionId: string): Promise<string> {
	console.log('[image_queue_do] fetching petition title', petitionId);
	const petitionResponse = await fetch(`https://petition.parliament.uk/petitions/${petitionId}.json`, { method: 'GET' });

	if (!petitionResponse.ok) throw new Error('Failed to fetch petition');

	console.log('[image_queue_do] petition fetched', petitionId);
	const data = await petitionResponse.json<{ data: { attributes: { action: string } } }>();

	const action = data?.data?.attributes?.action;
	console.log('[image_queue_do] petition title:', action);
	return action;
}
