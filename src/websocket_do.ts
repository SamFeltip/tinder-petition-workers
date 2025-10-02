import { DurableObject } from 'cloudflare:workers';

type Env = {
	IMAGES_BUCKET: R2Bucket;
	IMAGE_QUEUE: Queue;
	AI: Ai;
};

export class Room extends DurableObject {
	sockets: Map<WebSocket, string>;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sockets = new Map();
	}

	async fetch(req: Request) {
		if (req.headers.get('Upgrade') === 'websocket') {
			return this.handleWebSocket(req);
		}

		const url = new URL(req.url);
		if (url.pathname === '/notify') {
			return this.handleNotify(req);
		}

		return new Response('Not found', { status: 404 });
	}

	private async handleWebSocket(req: Request): Promise<Response> {
		const url = new URL(req.url);
		const id = url.searchParams.get('id');
		if (!id) return new Response('Missing id', { status: 400 });

		const [client, server] = Object.values(new WebSocketPair());
		server.accept();

		this.sockets.set(server, id);

		return new Response(null, { status: 101, webSocket: client });
	}

	private async handleNotify(req: Request): Promise<Response> {
		const { id, url } = await req.json<{ id: string; url: string }>();

		if (!id || !url) {
			return new Response('Missing id or url', { status: 400 });
		}

		this.sockets.forEach((wsId, ws) => {
			if (wsId === id) {
				ws.send(JSON.stringify({ id, url }));
			}
		});

		return new Response('ok');
	}

	async webSocketClose(ws: WebSocket) {
		this.sockets.delete(ws);
	}
}
