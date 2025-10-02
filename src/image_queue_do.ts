type Env = {
	IMAGES_BUCKET: R2Bucket;
	IMAGE_QUEUE: Queue;
	ROOM: DurableObjectNamespace;
	AI: Ai;
};

export class ImageGenerator {
	private inProgress: Set<string> = new Set();

	constructor(private state: DurableObjectState, private env: Env) {}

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
		const aiResp = await fetch('https://ai.example.com/generate', {
			method: 'POST',
			body: JSON.stringify({ prompt: title }),
			headers: { 'Content-Type': 'application/json' },
		});
		const arrayBuffer = await aiResp.arrayBuffer();

		// Store in R2
		await this.env.IMAGES_BUCKET.put(`${id}.png`, arrayBuffer);

		this.inProgress.delete(id);

		// Notify WebSocket DO
		const roomId = this.env.ROOM.idFromName(id);
		const room = this.env.ROOM.get(roomId);
		await room.fetch('https://internal/notify', {
			method: 'POST',
			body: JSON.stringify({
				id,
				url: `https://<your-r2-public-domain>/${id}.png`,
			}),
		});

		return new Response('ok');
	}
}

async function getPetitionTitle(petitionId: string): Promise<string> {
	const petitionResponse = await fetch(`https://petition.parliament.uk/petitions/${petitionId}.json`, { method: 'GET' });

	if (!petitionResponse.ok) throw new Error('Failed to fetch petition');

	const data = await petitionResponse.json<{ data: { attributes: { action: string } } }>();

	return data?.data?.attributes?.action;
}
