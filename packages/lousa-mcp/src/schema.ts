/**
 * Validation against the JSON Schema that `@openmaic/dsl` generates from its
 * own types. Nothing here describes a scene: this module only loads that
 * schema, makes its unions report the right branch, and phrases the errors.
 */
import sceneSchemaJson from '@openmaic/dsl/schema/scene.schema.json' with { type: 'json' };
import stageSchemaJson from '@openmaic/dsl/schema/stage.schema.json' with { type: 'json' };
import { Ajv, type ErrorObject, type ValidateFunction } from 'ajv';

export type JsonSchema = Record<string, unknown>;

/** One thing to fix: where it is, what is wrong, and what was expected. */
export interface Problem {
  campo: string;
  problema: string;
  esperado?: string;
  recebido?: string;
}

// Static imports, so the plugin's bundle carries the schemas with it.
const sceneSchema: JsonSchema = sceneSchemaJson;
const stageSchema: JsonSchema = stageSchemaJson;

const DEFINITION_PREFIX = '#/definitions/';

/** Definitions of every type reachable from a scene, by TypeScript name. */
export const sceneDefinitions = sceneSchema.definitions as Record<string, JsonSchema>;

export function definitionName(ref: string): string {
  return decodeURIComponent(ref.slice(DEFINITION_PREFIX.length));
}

function resolve(schema: JsonSchema, definitions: Record<string, JsonSchema>): JsonSchema {
  let current = schema;
  while (typeof current.$ref === 'string') current = definitions[definitionName(current.$ref)]!;
  return current;
}

function hasTypeTag(schema: JsonSchema): boolean {
  const properties = schema.properties as Record<string, JsonSchema> | undefined;
  return (
    properties?.type?.const !== undefined &&
    Array.isArray(schema.required) &&
    schema.required.includes('type')
  );
}

/**
 * Rewrite `anyOf` unions tagged by a constant `type` as discriminated `oneOf`.
 * They accept the same documents, but a bad text element is then reported
 * against the text element, not against all ten element kinds.
 */
function discriminate(node: unknown, definitions: Record<string, JsonSchema>): unknown {
  if (Array.isArray(node)) return node.map((item) => discriminate(item, definitions));
  if (typeof node !== 'object' || node === null) return node;
  const next = Object.fromEntries(
    Object.entries(node).map(([key, value]) => [key, discriminate(value, definitions)]),
  );
  const branches = next.anyOf;
  if (
    Array.isArray(branches) &&
    branches.every((branch) => hasTypeTag(resolve(branch as JsonSchema, definitions)))
  ) {
    delete next.anyOf;
    return {
      ...next,
      type: 'object',
      required: ['type'],
      discriminator: { propertyName: 'type' },
      oneOf: branches,
    };
  }
  return next;
}

function compile(schema: JsonSchema): ValidateFunction {
  const definitions = schema.definitions as Record<string, JsonSchema>;
  return new Ajv({ allErrors: true, strict: false, discriminator: true, verbose: true }).compile(
    discriminate(schema, definitions) as JsonSchema,
  );
}

const validateSceneSchema = compile(sceneSchema);
const validateStageSchema = compile(stageSchema);

/**
 * The app adds fields of its own beside a scene's content (`outlineId`, for
 * one), which the closed schema does not list. Unknown fields are therefore
 * tolerated at the top level only; `content` and `actions` stay strict.
 */
export function sceneSchemaProblems(scene: unknown): Problem[] {
  if (validateSceneSchema(scene)) return [];
  return toProblems(
    (validateSceneSchema.errors ?? []).filter(
      ({ keyword, instancePath }) => keyword !== 'additionalProperties' || instancePath !== '',
    ),
  );
}

export function stageSchemaProblems(stage: unknown): Problem[] {
  return validateStageSchema(stage) ? [] : toProblems(validateStageSchema.errors ?? []);
}

/** `/content/canvas/elements/0/left` → `conteudo.canvas.elements[0].left`. */
export function fieldPath(pointer: string): string {
  const parts = pointer
    .split('/')
    .slice(1)
    .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'));
  if (parts[0] === 'content') parts[0] = 'conteudo';
  if (parts[0] === 'actions') parts[0] = 'acoes';
  return parts.reduce(
    (path, part) => (/^\d+$/.test(part) ? `${path}[${part}]` : path ? `${path}.${part}` : part),
    '',
  );
}

const TYPE_NAMES: Record<string, string> = {
  string: 'texto',
  number: 'número',
  integer: 'número inteiro',
  boolean: 'true ou false',
  array: 'lista',
  object: 'objeto',
  null: 'null',
};

function describe(schema: unknown): string | undefined {
  if (typeof schema !== 'object' || schema === null) return undefined;
  const node = schema as JsonSchema;
  if (node.const !== undefined) return JSON.stringify(node.const);
  if (Array.isArray(node.enum))
    return `um de ${node.enum.map((v) => JSON.stringify(v)).join(', ')}`;
  if (typeof node.$ref === 'string') {
    const target = sceneDefinitions[definitionName(node.$ref)];
    return (target && describe(target)) ?? definitionName(node.$ref);
  }
  if (typeof node.type === 'string') return TYPE_NAMES[node.type] ?? node.type;
  return undefined;
}

export function preview(value: unknown): string {
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

function toProblem(error: ErrorObject): Problem {
  const campo = fieldPath(error.instancePath) || 'cena';
  const params = error.params as Record<string, unknown>;
  const parent = error.parentSchema as JsonSchema | undefined;
  const properties = parent?.properties as JsonSchema | undefined;
  switch (error.keyword) {
    case 'required': {
      const missing = String(params.missingProperty);
      return {
        campo: `${campo}.${missing}`,
        problema: 'campo obrigatório ausente',
        esperado: describe(properties?.[missing]),
      };
    }
    case 'additionalProperties':
      return {
        campo: `${campo}.${String(params.additionalProperty)}`,
        problema: 'campo que não existe neste formato',
        esperado: `somente: ${Object.keys(properties ?? {}).join(', ')}`,
      };
    case 'discriminator': {
      const branches = (parent?.oneOf as JsonSchema[] | undefined) ?? [];
      const tags = branches.map(
        (branch) =>
          (resolve(branch, sceneDefinitions).properties as Record<string, JsonSchema>).type!.const,
      );
      return {
        campo: `${campo}.type`,
        problema: 'tipo desconhecido',
        esperado: `um de ${tags.map((tag) => JSON.stringify(tag)).join(', ')}`,
        recebido: preview(params.tagValue),
      };
    }
    case 'type':
    case 'enum':
    case 'const':
      return {
        campo,
        problema: 'valor do tipo errado ou fora da lista permitida',
        esperado: describe(parent),
        recebido: preview(error.data),
      };
    default:
      return {
        campo,
        problema: error.message ?? error.keyword,
        esperado: describe(parent),
        recebido: preview(error.data),
      };
  }
}

function toProblems(errors: readonly ErrorObject[]): Problem[] {
  return dedupe(errors.map(toProblem));
}

/** Keep the first problem reported for each field. */
export function dedupe(problems: readonly Problem[]): Problem[] {
  const seen = new Set<string>();
  return problems.filter(({ campo }) => !seen.has(campo) && Boolean(seen.add(campo)));
}
