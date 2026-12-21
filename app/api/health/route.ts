import packageJson from '@/package.json';
import { apiSuccess } from '@/lib/server/api-response';
import { resolveServerGenerationCapabilities } from '@/lib/server/generation-capabilities';
import { getParallelSceneConcurrency } from '@/lib/server/provider-config';

// `npm_package_version` exists only when a package manager starts the server;
// the Docker image runs `node server.js` directly.
const version = process.env.npm_package_version || packageJson.version;

export async function GET() {
  return apiSuccess({
    status: 'ok',
    version,
    accessCodeConfigured: Boolean(process.env.ACCESS_CODE),
    capabilities: await resolveServerGenerationCapabilities(),
    // How many scenes the browser may generate at once (PARALLEL_SCENE_CONCURRENCY).
    generation: { parallelSceneConcurrency: getParallelSceneConcurrency() },
  });
}
