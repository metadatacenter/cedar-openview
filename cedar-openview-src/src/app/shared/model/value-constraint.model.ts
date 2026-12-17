import {CedarArtifact} from './cedar-artifact.model';

export interface ControlledTermSource {
  '@id'?: string;
  uri?: string;
  acronym?: string;
  name?: string;
  source?: string;
  prefLabel?: string;
  label?: string;
  sourceUri?: string;
  maxDepth?: number;
  numTerms?: number;
  ontologyVersion?: string;
  exclusions?: string[];
}

export interface ValueConstraintCodedVersion {
  id?: string;
  effectiveDate?: string;
  declaredVersion?: string;
}

export interface ValueConstraintCodedEntry {
  type?: 'ontology' | 'branch' | 'class' | string;
  sourceSystem?: string;
  sourceAcronym?: string;
  sourceName?: string;
  sourceIri?: string;
  sourceUri?: string;
  termIri?: string;
  termType?: string;
  termLabel?: string;
  termDisplayLabel?: string;
  termBaseIri?: string;
  termBaseLabel?: string;
  termMaxDepth?: number;
  termCount?: number;
  version?: 'latest' | ValueConstraintCodedVersion;
  exclusions?: string[];
  links?: Record<string, unknown>;
}

export interface ValueConstraintRulesDocument {
  datatype?: string;
  multipleChoice?: boolean;
  minLength?: number;
  maxLength?: number;
  regex?: string;
  minValue?: number | string;
  maxValue?: number | string;
  decimalPlaces?: number;
  unit?: string;
  granularity?: string;
  timezoneEnabled?: boolean;
  coarsestGranularity?: string;
  finestGranularity?: string;
  values?: ValueConstraintCodedEntry[];
  // Legacy inline-field fallbacks
  numberType?: string;
  decimalPlace?: number;
  unitOfMeasure?: string;
  temporalType?: string;
  temporalGranularity?: string;
  defaultValue?: unknown;
  ontologies?: ControlledTermSource[];
  branches?: ControlledTermSource[];
  classes?: ControlledTermSource[];
  valueSets?: ControlledTermSource[];
}

export class ValueConstraintArtifact extends CedarArtifact {
  '@id'?: string;
  'schema:identifier'?: string;
  'schema:schemaVersion'?: string;
  'skos:prefLabel'?: string;
  'skos:altLabel'?: string[];
  '_valueConstraints'?: ValueConstraintRulesDocument;
  '_annotations'?: Record<string, unknown>;
}
