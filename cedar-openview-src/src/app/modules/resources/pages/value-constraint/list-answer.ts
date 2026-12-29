/** The source of an answer that a list defines itself, such as a caDSR permissible value. */
export const LIST_SOURCE = 'LOCAL';

/** The registry that defines a list's answer, where the answer's IRI names one. */
export function answerRegistry(iri: string): string[] {
  return iri.includes('/cadsr/value-domains/') ? ['caDSR'] : [];
}
