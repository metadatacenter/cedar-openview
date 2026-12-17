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

export interface ValueConstraintRulesDocument {
  datatype?: string;
  multipleChoice?: boolean;
  minLength?: number;
  maxLength?: number;
  regex?: string;
  numberType?: string;
  minValue?: number | string;
  maxValue?: number | string;
  decimalPlace?: number;
  unitOfMeasure?: string;
  temporalType?: string;
  temporalGranularity?: string;
  timezoneEnabled?: boolean;
  coarsestGranularity?: string;
  finestGranularity?: string;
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
