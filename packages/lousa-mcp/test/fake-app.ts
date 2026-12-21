import { OpenMaicClient, type LessonDocument, type StoredScene } from '../src/client.js';

export const BASE_URL = 'http://127.0.0.1:3000';

/** An in-memory stand-in for the app's HTTP API, which records every request. */
export function fakeApp() {
  const documents = new Map<string, LessonDocument>();
  const completed = new Set<string>();
  const requests: { method: string; url: string }[] = [];

  const respond = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), { status });

  const fetchImpl = (async (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    requests.push({ method, url: input });
    const { pathname } = new URL(input);
    const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined;

    if (pathname === '/api/health') return respond(200, { success: true, version: '1.7.0' });
    if (pathname === '/api/stages') {
      const stages = [...documents.values()].map(({ stage }) => ({
        id: stage.id,
        name: stage.name,
      }));
      return respond(200, { stages });
    }
    const done = /^\/api\/stages\/([^/]+)\/generation-complete$/.exec(pathname);
    if (done) {
      completed.add(done[1]!);
      return respond(200, { ok: true });
    }
    const [, id, , sceneId] =
      /^\/api\/persistence\/documents\/([^/]+)(\/scenes\/([^/]+))?$/.exec(pathname) ?? [];
    if (!id) return respond(404);
    if (method === 'PUT' && !sceneId) {
      documents.set(id, body as LessonDocument);
      return respond(204);
    }
    const document = documents.get(id);
    if (!document) return respond(404, { error: { code: 'DOCUMENT_NOT_FOUND', message: 'x' } });
    if (method === 'PUT') {
      const scene = body as StoredScene;
      document.scenes = [...document.scenes.filter((s) => s.id !== sceneId), scene];
      return respond(204);
    }
    return respond(200, document);
  }) as unknown as typeof fetch;

  return {
    client: new OpenMaicClient(BASE_URL, fetchImpl),
    documents,
    completed,
    requests,
  };
}
