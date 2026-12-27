/** The label the embeddable components show for an artifact: its preferred label, or else its name. */
export function artifactLabel(artifact: {'skos:prefLabel'?: string; 'schema:name'?: string}): string {
  return artifact['skos:prefLabel'] || artifact['schema:name'] || '';
}
