// Entrada de Netlify: traduce cada petición a la app y devuelve su respuesta.
import { app } from '../app.mjs';

export default async (request, context) => {
  const r = await app().handle({
    method: request.method, url: request.url, headers: Object.fromEntries(request.headers),
    body: async () => { const b = Buffer.from(await request.arrayBuffer()); if (b.length > 20000) throw Object.assign(new Error('Demasiados datos.'), { status: 413 }); return b; },
    later: p => context.waitUntil(p),
  });
  const headers = new Headers(); for (const [k, v] of Object.entries(r.headers)) for (const x of [v].flat()) headers.append(k, x);
  return new Response(r.body, { status: r.status, headers });
};
export const config = {
  path: ['/api/*', '/entrar', '/oauth/callback', '/oauth/continuar', '/hevy-webhook'],
  rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
