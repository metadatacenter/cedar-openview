/** The registry that defines a list's answer, where the answer's IRI names one. */
export function answerRegistry(iri: string): string[] {
  return iri.includes('/cadsr/value-domains/') ? ['caDSR'] : [];
}

// Expansion rows carry no kind. Only an unambiguous match in the originating
// rule may be presented as a listed answer, even if the IRI is shared.
export function listedMember(entries: unknown, member: {iri: string; sourceAcronym?: string | null}): boolean {
  const matches: boolean[] = [];
  function collect(items: unknown): void {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as Record<string, unknown>;
      if (entry['type'] === 'intersection') collect(entry['of']);
      if (entry['type'] === 'reference') collect((entry['resolved'] as Record<string, unknown> | undefined)?.['values']);
      if (entry['type'] === 'class' && entry['termIri'] === member.iri && entry['sourceAcronym'] === member.sourceAcronym) {
        matches.push(entry['termType'] === 'value' && !entry['sourceIri'] && !entry['version']
          && String(entry['sourceSystem'] || 'bioportal').toLowerCase() === 'bioportal');
      }
    }
  }
  collect(entries);
  return matches.length > 0 && matches.every(Boolean);
}
