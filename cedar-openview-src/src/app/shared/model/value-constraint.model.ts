import {CedarArtifact} from './cedar-artifact.model';

export interface ControlledTermSource {
  type?: string;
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
  iri?: string;
  sourceSystem?: string;
  version?: ValueConstraintCodedVersion;
  links?: Record<string, unknown>;
  operator?: string;
  exclusions?: string[];
}

export interface ValueConstraintCodedVersion {
  id?: string;
  effectiveDate?: string;
  declaredVersion?: string;
}

/**
 * How a branch selects terms beneath its root. `is-a` admits the root and every descendant,
 * `descendant-of` every descendant but not the root, and `descendant-leaf` only descendants with no
 * children of their own. A branch that states no operator selects as `is-a` does.
 */
export type ValueConstraintBranchOperator = 'is-a' | 'descendant-of' | 'descendant-leaf';

export interface ValueConstraintCodedEntry {
  type?: 'ontology' | 'branch' | 'class' | 'reference' | 'intersection' | string;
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
  /** A branch's selection operator. */
  operator?: ValueConstraintBranchOperator | string;
  /** A source's pinned version, or a reference's exact published version. */
  version?: 'latest' | ValueConstraintCodedVersion | string;
  exclusions?: string[];
  /** The value constraint a `reference` entry identifies. */
  id?: string;
  /** The operands of an `intersection` entry. */
  of?: ValueConstraintCodedEntry[];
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
  /** Entries whose terms are removed from those `values` admit. */
  exclude?: ValueConstraintCodedEntry[];
  /** Whether inactive (obsolete) terms are admitted. */
  includeInactive?: boolean;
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

/** One term an expansion of a coded value constraint enumerates. */
export interface ExpandedTermMember {
  iri: string;
  code?: string | null;
  display?: string | null;
  system?: string | null;
  version?: string | null;
  inactive: boolean;
  sourceAcronym?: string | null;
}

/** One page of `GET /value-constraints/{id}/expand`. */
export interface ValueConstraintExpansionResponse {
  status: 'complete' | 'unavailable';
  total: number;
  totalCapped: boolean;
  offset: number;
  limit: number;
  members: ExpandedTermMember[];
  diagnostics: string[];
}

/** The query `GET /value-constraints/{id}/expand` accepts. */
export interface ValueConstraintExpansionParams {
  filter?: string;
  limit?: number;
  offset?: number;
  activeOnly?: boolean;
  lang?: string;
}
