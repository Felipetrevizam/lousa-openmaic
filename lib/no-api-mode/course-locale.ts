/**
 * The language tag a course names in its language directive ("Idioma da aula:
 * pt-BR. …"), so its narration gets a voice of the course's language even when
 * the interface is in another one. Undefined when the directive names none.
 */
export function courseSpeechLocale(languageDirective: string | undefined): string | undefined {
  return languageDirective?.match(/\b[a-z]{2,3}(?:-[A-Z][a-z]{3})?-[A-Z]{2}\b/)?.[0];
}
