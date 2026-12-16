import type { RequestHandler } from '@sveltejs/kit';
import { chat } from '$lib/server/chat';

// Mirrors the upstream `chat_batch` / `online_count` stream, as SSE.
export const GET: RequestHandler = () => {
let unsubscribe = () => {};
const stream = new ReadableStream({
start(controller) {
const encoder = new TextEncoder();
const send = (event: string, data: unknown) => {
controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
};
send('online', chat.onlineCount);
unsubscribe = chat.subscribe(send);
},
cancel() {
unsubscribe();
}
});
return new Response(stream, {
headers: {
'Content-Type': 'text/event-stream',
'Cache-Control': 'no-cache, no-transform',
Connection: 'keep-alive',
'X-Accel-Buffering': 'no'
}
});
};
