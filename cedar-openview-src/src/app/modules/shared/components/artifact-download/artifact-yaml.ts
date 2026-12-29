import {CedarReaders, CedarWriters, JsonNode} from 'cedar-model-typescript-library';

/**
 * A stored element or field as CEDAR YAML.
 *
 * This file is loaded on demand. It names what it uses of the model library, so the build leaves the
 * rest of the library out of the file a visitor downloads.
 */
export function artifactYaml(artifact: object, kind: 'element' | 'field', compact: boolean): string {
  const readers = CedarReaders.json().getStrict();
  const writers = CedarWriters.yaml().getStrict();
  if (kind === 'element') {
    const {element} = readers.getTemplateElementReader().readFromObject(artifact as JsonNode);
    return writers.getTemplateElementWriter().getAsYamlString(element, compact);
  }
  const {field} = readers.getTemplateFieldReader().readFromObject(artifact as JsonNode);
  return writers.getFieldWriterForField(field).getAsYamlString(field, compact);
}
