import type { Action, GeneratedAgentConfig, Stage } from '@openmaic/dsl';

/** A persisted scene as this server reads it back. */
export interface StoredScene {
  id: string;
  stageId: string;
  type: string;
  title: string;
  order: number;
  content: Record<string, unknown>;
  actions?: Action[];
  createdAt?: number;
  updatedAt?: number;
}

/** One planned scene. `origem` is ours; the app keeps the outline as opaque JSON. */
export interface OutlineItem {
  id: string;
  type: 'slide' | 'quiz' | 'interactive' | 'pbl';
  title: string;
  description: string;
  keyPoints: string[];
  order: number;
  widgetType?: string;
  origem?: string;
}

export interface LessonDocument {
  stage: Stage & { generatedAgentConfigs?: GeneratedAgentConfig[] };
  scenes: StoredScene[];
  outline?: {
    outlines: OutlineItem[];
    requirement?: string;
    generationComplete?: boolean;
    createdAt: number;
    updatedAt: number;
  };
}

export interface LessonSummary {
  id: string;
  name: string;
  createdAt?: number;
}

/** One try at a quiz, as the app records it while the learner answers. */
export interface QuizAttempt {
  phase: 'draft' | 'submitted' | 'reviewed';
  answers: Record<string, string | string[]>;
  results?: { questionId: string; correct: boolean | null; earned: number; aiComment?: string }[];
}

/** A failure talking to the app, already phrased for the person reading it. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

const TIMEOUT_MS = 30_000;

/** Thin client over the app's existing local HTTP API. It adds no route of its own. */
export class OpenMaicClient {
  constructor(
    readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  lessonUrl(id: string): string {
    return `${this.baseUrl}/classroom/${encodeURIComponent(id)}`;
  }

  async health(): Promise<{ version?: string }> {
    return (await this.request('GET', '/api/health')) as { version?: string };
  }

  async listLessons(): Promise<LessonSummary[]> {
    const body = (await this.request('GET', '/api/stages')) as { stages?: LessonSummary[] };
    return body.stages ?? [];
  }

  async getLesson(id: string): Promise<LessonDocument> {
    return (await this.request('GET', documentPath(id))) as LessonDocument;
  }

  async putLesson(document: LessonDocument): Promise<void> {
    await this.request('PUT', documentPath(document.stage.id), document);
  }

  async putScene(scene: { id: string; stageId: string }): Promise<void> {
    await this.request(
      'PUT',
      `${documentPath(scene.stageId)}/scenes/${encodeURIComponent(scene.id)}`,
      scene,
    );
  }

  async markComplete(id: string): Promise<void> {
    await this.request('POST', `/api/stages/${encodeURIComponent(id)}/generation-complete`);
  }

  /** The local learner's attempts at one quiz scene, oldest first. */
  async listQuizAttempts(id: string, sceneId: string): Promise<QuizAttempt[]> {
    const runtime = '/api/persistence/runtime';
    const { learnerKey } = (await this.request('GET', '/api/persistence/learner-key')) as {
      learnerKey: string;
    };
    const sessions = (await this.request(
      'GET',
      `${runtime}/stages/${encodeURIComponent(id)}/learners/${encodeURIComponent(learnerKey)}/sessions`,
    )) as { id: string; kind: string; createdAt: string }[];
    const attempts: QuizAttempt[] = [];
    for (const session of sessions
      .filter(({ kind }) => kind === 'quizAttempt')
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))) {
      const records = (await this.request(
        'GET',
        `${runtime}/sessions/${encodeURIComponent(session.id)}/records?sceneId=${encodeURIComponent(sceneId)}`,
      )) as { seq: number; payload: QuizAttempt }[];
      const last = records.sort((a, b) => a.seq - b.seq).at(-1);
      if (last) attempts.push(last.payload);
    }
    return attempts;
  }

  private async request(method: string, path: string, body?: unknown): Promise<unknown> {
    let response: Response;
    let text: string;
    try {
      response = await this.fetchImpl(this.baseUrl + path, {
        method,
        headers: body === undefined ? undefined : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        // A redirect could lead away from this computer.
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await response.text();
    } catch {
      throw new AppError(
        `O OpenMAIC não respondeu em ${this.baseUrl}. Verifique se ele está aberto e se a porta está certa (variável LOUSA_URL).`,
      );
    }

    let payload: unknown;
    try {
      payload = text ? JSON.parse(text) : undefined;
    } catch {
      payload = undefined;
    }
    if (response.ok) {
      if (text && payload === undefined) {
        throw new AppError(
          `${this.baseUrl} respondeu, mas não parece ser o OpenMAIC. Verifique a porta na variável LOUSA_URL.`,
          response.status,
        );
      }
      return payload;
    }
    throw this.toAppError(response.status, payload);
  }

  private toAppError(status: number, payload: unknown): AppError {
    const error = (payload as { error?: unknown } | undefined)?.error;
    const nested = typeof error === 'object' && error !== null ? error : undefined;
    const message =
      (nested as { message?: string } | undefined)?.message ??
      (typeof error === 'string' ? error : undefined);
    const details = (nested as { details?: unknown } | undefined)?.details;
    if (status === 401) {
      return new AppError(
        'O OpenMAIC está protegido por ACCESS_CODE, que este servidor não usa. Na instalação local, remova ACCESS_CODE e mantenha OWNER_SINGLE_USER=true.',
        status,
      );
    }
    if (status === 404) {
      return new AppError(
        'Não encontrado no OpenMAIC. Confira o id_aula com ler_aula sem parâmetros. Se nenhuma aula aparecer, o banco de dados (DATABASE_URL) pode não estar configurado.',
        status,
      );
    }
    return new AppError(
      `O OpenMAIC recusou a operação (HTTP ${status})${message ? `: ${message}` : '.'}`,
      status,
      details,
    );
  }
}

function documentPath(id: string): string {
  return `/api/persistence/documents/${encodeURIComponent(id)}`;
}
