import { DurableObject } from 'cloudflare:workers';

type Env = {};

export class Counter extends DurableObject {
	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.ctx.blockConcurrencyWhile(async () => {
			await this.ctx.storage.put<Map<WebSocket, string>>('sockets', new Map());
		});
	}

	async fetch(request: Request) {
		const url = new URL(request.url);
		const id = url.searchParams.get('id');
		if (!id) return new Response('Missing id', { status: 400 });

		const [client, server] = Object.values(new WebSocketPair());
		this.ctx.acceptWebSocket(server);

		let sockets = await this.ctx.storage.get<Map<WebSocket, string>>('sockets');
		if (!sockets) sockets = new Map();
		sockets.set(server, id);

		return new Response(null, { status: 101, webSocket: client });
	}
}
