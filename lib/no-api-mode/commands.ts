/** The commands of the `lousa` plugin that stand in for live model features. */
function command(name: string, argument: string): string {
  return `/lousa:${name} ${argument}`;
}

/** The plugin finds a lesson by its classroom link. */
function lessonLink(stageId: string | undefined): string {
  return stageId ? `${window.location.origin}/classroom/${encodeURIComponent(stageId)}` : '';
}

export const lessonCommand = (example: string) => command('aula', example);

export const questionCommand = (stageId: string | undefined, question: string) =>
  command('duvida', [lessonLink(stageId), question].filter(Boolean).join(' '));

export const gradingCommand = (stageId: string | undefined) =>
  command('corrigir', lessonLink(stageId)).trim();

export const resumeCommand = (stageId: string | undefined) =>
  command('aula', `continuar ${lessonLink(stageId)}`).trim();
