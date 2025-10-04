import { DurableObject } from 'cloudflare:workers';
import { Env } from './env';

export class ImageRequests extends DurableObject {
	sessions: Map<WebSocket, { [key: string]: string }>;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sessions = new Map();

		this.ctx.getWebSockets().forEach((ws) => {
			let attachment = ws.deserializeAttachment();
			if (attachment) {
				this.sessions.set(ws, { ...attachment });
			}
		});
	}

	async fetch(req: Request): Promise<Response> {
		const url = new URL(req.url);
		const id = url.searchParams.get('id');
		if (!id) return new Response('Missing id', { status: 400 });

		// add connection
		const client = await this.addConnection(id);

		console.log('[image_request_do] returning websocket client');
		return new Response(null, { status: 101, webSocket: client });
	}

	async addConnection(petitionId: string): Promise<WebSocket> {
		const [client, server] = Object.values(new WebSocketPair());

		this.ctx.acceptWebSocket(server);

		const id = crypto.randomUUID();
		server.serializeAttachment({ id, petitionId });
		this.sessions.set(server, { id, petitionId });

		return client;
	}

	async handleNotify(id: string, url: string): Promise<Response> {
		// const { id, url } = await req.json<{ id: string; url: string }>();

		if (!id || !url) {
			return new Response('Missing id or url', { status: 400 });
		}

		// this.sockets.forEach((wsId, ws) => {
		// 	if (wsId === id) {
		// 		ws.send(JSON.stringify({ id, url }));
		// 	}
		// });

		this.ctx.getWebSockets().forEach((ws, i) => {
			// const sessionAttachment = ws.deserializeAttachment();
			// if (sessionAttachment?.petitionId === id) {
			// 	ws.send(JSON.stringify({ id, url }));
			// }
			ws.send(JSON.stringify({ id, url }));
		});

		return new Response('ok');
	}

	async webSocketClose(ws: WebSocket, code: number, reason: string, wasClean: boolean) {
		// If the client closes the connection, the runtime will invoke the webSocketClose() handler.
		ws.close(code, 'Durable Object is closing WebSocket');
	}
}
