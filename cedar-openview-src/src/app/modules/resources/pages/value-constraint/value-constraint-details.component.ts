import {ChangeDetectionStrategy, Component, inject, Input} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {JsonSourcePolicy} from 'cedar-model-typescript-library/policy';
import {
  ControlledTermSource,
  ValueConstraintArtifact,
  ValueConstraintCodedEntry,
  ValueConstraintRulesDocument,
} from '../../../../shared/model/value-constraint.model';
import {displayDate} from '../../../shared/util/display-date';
import {fileStem, saveFile} from '../../../shared/util/file-download';
import {openViewRoute} from '../../../../services/cedar-link';
import {answerRegistry} from './list-answer';

const KNOWN_GRANULARITIES = new Set(['year', 'month', 'day', 'hour', 'minute', 'second', 'decimalSecond']);
const TEMPORAL_TYPE_KEYS: Record<string, string> = {
  'xsd:date': 'ValueConstraint.TemporalTypes.date',
  'xsd:time': 'ValueConstraint.TemporalTypes.time',
  'xsd:dateTime': 'ValueConstraint.TemporalTypes.dateTime',
};

const BRANCH_OPERATOR_KEYS: Record<string, string> = {
  'is-a': 'ValueConstraint.BranchOperators.isA',
  'descendant-of': 'ValueConstraint.BranchOperators.descendantOf',
  'descendant-leaf': 'ValueConstraint.BranchOperators.descendantLeaf',
};

const SOURCE_SYSTEM_LABELS: Record<string, string> = {
  bioportal: 'BioPortal',
  'bioportal-current': 'BioPortal',
  agroportal: 'AgroPortal',
  ecoportal: 'EcoPortal',
  ols: 'OLS',
  cadsr: 'caDSR',
};

function formatSourceSystem(system: string): string {
  return SOURCE_SYSTEM_LABELS[system.toLowerCase()] ?? system;
}

/** Whether a list defines this answer itself, so that it belongs to no vocabulary and has no release. */
function definedByTheList(entry: ValueConstraintCodedEntry): boolean {
  return (
    entry.type === 'class' &&
    entry.termType === 'value' &&
    (entry.sourceSystem || 'bioportal').toLowerCase() === 'bioportal' &&
    !entry.sourceIri &&
    !entry.version
  );
}

export interface ControlledTermRow {
  kind: 'ontology' | 'branch' | 'class' | 'reference' | 'intersection';
  label: string;
  iri: string;
  scope: string;
  exclusions: string[];
  /** Maximum branch traversal depth when configured. */
  maxDepth?: number;
  /** Pinned reference version when not `latest`. */
  refVersion?: string;
  /** OpenView router link for a referenced value constraint. */
  route?: string[];
  /** The translation key describing a branch's stated operator. */
  operatorKey?: string;
  /** The rows of an intersection's operands. */
  operands?: ControlledTermRow[];
}

export interface RuleEntry {
  labelKey: string;
  value?: string;
  valueKey?: string;
  code?: boolean;
}

export interface AnnotationEntry {
  predicate: string;
  value: string;
}

/** What a value constraint holds, on its own page and in a folder's preview of it. */
@Component({
  selector: 'app-value-constraint-details',
  templateUrl: './value-constraint-details.component.html',
  styleUrls: ['./value-constraint-details.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ValueConstraintDetailsComponent {
  private readonly translate = inject(TranslateService);

  @Input({required: true}) valueConstraint!: ValueConstraintArtifact;
  /** Whether this is a folder's preview, which offers no downloads. */
  @Input() preview = false;

  yamlError = false;

  get rules(): ValueConstraintRulesDocument {
    return this.valueConstraint._valueConstraints ?? {};
  }

  get datatype(): string {
    return this.rules.datatype ?? '';
  }

  get datatypeLabelKey(): string {
    switch (this.datatype) {
      case 'iri':
        return 'ValueConstraint.Datatypes.ControlledTerm';
      case 'xsd:string':
        return 'ValueConstraint.Datatypes.Text';
      case 'xsd:decimal':
      case 'xsd:integer':
      case 'xsd:int':
      case 'xsd:long':
      case 'xsd:float':
      case 'xsd:double':
        return 'ValueConstraint.Datatypes.Numeric';
      case 'xsd:date':
      case 'xsd:time':
      case 'xsd:dateTime':
        return 'ValueConstraint.Datatypes.Temporal';
      case 'xsd:duration':
        return 'ValueConstraint.Datatypes.Duration';
      case 'xsd:boolean':
        return 'ValueConstraint.Datatypes.Boolean';
      default:
        return 'ValueConstraint.Datatypes.Other';
    }
  }

  get isControlledTerm(): boolean {
    return this.datatype === 'iri';
  }

  get isBoolean(): boolean {
    return this.datatype === 'xsd:boolean';
  }

  /** Whether the expansion preview applies, which it does to a controlled-term constraint. */
  get showExpansionPreview(): boolean {
    return this.isControlledTerm && !!this.valueConstraint['@id'];
  }

  /** Whether any row carries legacy per-source exclusions so the Exclusions column is meaningful. */
  hasLegacyExclusions(rows: ControlledTermRow[]): boolean {
    return rows.some((row) => row.exclusions.length > 0);
  }

  /** The rows of the coded `exclude` list, whose terms are removed from those the values admit. */
  get excludedRows(): ControlledTermRow[] {
    if (!this.isControlledTerm || !Array.isArray(this.rules.exclude)) return [];
    return this.codedEntriesToRows(this.rules.exclude);
  }

  get controlledTermRows(): ControlledTermRow[] {
    if (!this.isControlledTerm) return [];
    const rows: ControlledTermRow[] = [];
    if (Array.isArray(this.rules.values) && this.rules.values.length > 0) {
      return this.codedEntriesToRows(this.rules.values);
    }
    const pushRows = (
      kind: ControlledTermRow['kind'],
      items?: ControlledTermSource[],
    ) => {
      if (!Array.isArray(items)) return;
      for (const item of items) {
        const iri = item.uri || item['@id'] || item.sourceUri || '';
        const label = item.prefLabel || item.label || item.name || item.acronym || item.source || iri;
        const scopeParts: string[] = [];
        if (item.acronym && item.acronym !== label) scopeParts.push(item.acronym);
        else if (kind === 'class' && item.type === 'Value') scopeParts.push(...answerRegistry(iri));
        else if (item.source && item.source !== label) scopeParts.push(item.source);
        if (item.ontologyVersion) scopeParts.push(`v${item.ontologyVersion}`);
        const exclusions = Array.isArray(item.exclusions)
          ? item.exclusions.filter((ex): ex is string => typeof ex === 'string' && ex.length > 0)
          : [];
        const row: ControlledTermRow = {
          kind,
          label,
          iri,
          scope: scopeParts.join(' · '),
          exclusions,
        };
        if (item.maxDepth != null) row.maxDepth = item.maxDepth;
        rows.push(row);
      }
    };
    pushRows('ontology', this.rules.ontologies);
    pushRows('branch', this.rules.branches);
    pushRows('class', this.rules.classes);
    return rows;
  }

  private codedEntriesToRows(entries: ValueConstraintCodedEntry[]): ControlledTermRow[] {
    const rows: ControlledTermRow[] = [];
    for (const entry of entries) {
      const row = entry && typeof entry === 'object' ? this.codedEntryToRow(entry) : null;
      if (row) rows.push(row);
    }
    return rows;
  }

  private codedEntryToRow(entry: ValueConstraintCodedEntry): ControlledTermRow | null {
    const kind = entry.type;
    if (kind === 'reference') {
      const id = typeof entry.id === 'string' ? entry.id : '';
      const version = typeof entry.version === 'string' && entry.version !== 'latest' ? entry.version : '';
      const row: ControlledTermRow = {kind, label: '', iri: id, scope: '', exclusions: []};
      if (id) row.route = openViewRoute('value-constraint', id);
      if (version) row.refVersion = version;
      return row;
    }
    if (kind === 'intersection') {
      // Operands are atomic: an intersection nested in another is not a valid operand.
      const operands = this.codedEntriesToRows(Array.isArray(entry.of) ? entry.of : [])
        .filter((operand) => operand.kind !== 'intersection');
      const exclusions = [...new Set(operands.flatMap((operand) => operand.exclusions))];
      return {kind, label: '', iri: '', scope: '', exclusions, operands};
    }
    if (kind !== 'ontology' && kind !== 'branch' && kind !== 'class') return null;
    const exclusions = Array.isArray(entry.exclusions)
      ? entry.exclusions.filter((ex): ex is string => typeof ex === 'string' && ex.length > 0)
      : [];
    const versionLabel =
      entry.version && typeof entry.version === 'object'
        ? entry.version.declaredVersion || entry.version.id || ''
        : '';
    const scopeParts: string[] = [];
    let iri = '';
    let label = '';

    if (kind === 'ontology') {
      // The canonical IRI, else the service address a stored entry states. None is derived from the acronym.
      iri = entry.sourceIri || entry.sourceUri || '';
      label = entry.sourceName || entry.sourceAcronym || iri;
      if (entry.sourceAcronym && entry.sourceAcronym !== label) scopeParts.push(entry.sourceAcronym);
    } else if (kind === 'branch') {
      iri = entry.termBaseIri || '';
      label = entry.termBaseLabel || iri || entry.sourceName || entry.sourceAcronym || '';
      const source = entry.sourceAcronym || entry.sourceName;
      if (source && source !== label) scopeParts.push(source);
    } else {
      iri = entry.termIri || '';
      label = entry.termDisplayLabel || entry.termLabel || iri;
      const source = entry.sourceAcronym || entry.sourceName;
      if (definedByTheList(entry)) scopeParts.push(...answerRegistry(iri));
      else if (source && source !== label) scopeParts.push(source);
    }

    if (entry.sourceSystem && !definedByTheList(entry)) scopeParts.push(formatSourceSystem(entry.sourceSystem));
    if (versionLabel) scopeParts.push(versionLabel);

    const row: ControlledTermRow = {
      kind,
      label,
      iri,
      scope: scopeParts.join(' · '),
      exclusions,
    };
    if (kind === 'branch' && entry.termMaxDepth != null && entry.termMaxDepth > 0) {
      row.maxDepth = entry.termMaxDepth;
    }
    const operatorKey = kind === 'branch' && entry.operator ? BRANCH_OPERATOR_KEYS[entry.operator] : undefined;
    if (operatorKey) row.operatorKey = operatorKey;
    return row;
  }

  /** Human-readable default value across all constraint datatypes, or null when unset. */
  get formattedDefaultValue(): string | null {
    const val = this.rules.defaultValue;
    if (val == null || val === '') return null;
    if (typeof val === 'object') {
      const record = val as Record<string, unknown>;
      const label = typeof record['rdfs:label'] === 'string' ? record['rdfs:label'] : '';
      const id = typeof record['@id'] === 'string' ? record['@id'] : '';
      if (label && id) return `${label} (${id})`;
      if (label || id) return label || id;
      return JSON.stringify(val);
    }
    return String(val);
  }

  private granularityEntry(labelKey: string, value: string): RuleEntry {
    if (KNOWN_GRANULARITIES.has(value)) {
      return {labelKey, valueKey: `ValueConstraint.Granularities.${value}`};
    }
    return {labelKey, value};
  }

  get ruleEntries(): RuleEntry[] {
    const r = this.rules;
    const entries: RuleEntry[] = [];
    if (this.datatype === 'xsd:string') {
      if (r.minLength != null) entries.push({labelKey: 'ValueConstraint.Rules.MinLength', value: String(r.minLength)});
      if (r.maxLength != null) entries.push({labelKey: 'ValueConstraint.Rules.MaxLength', value: String(r.maxLength)});
      if (r.regex) entries.push({labelKey: 'ValueConstraint.Rules.Regex', value: r.regex, code: true});
    } else if (
      this.datatype === 'xsd:decimal' ||
      this.datatype === 'xsd:integer' ||
      this.datatype === 'xsd:int' ||
      this.datatype === 'xsd:long' ||
      this.datatype === 'xsd:float' ||
      this.datatype === 'xsd:double'
    ) {
      entries.push({labelKey: 'ValueConstraint.Rules.NumberType', value: r.numberType || this.datatype, code: true});
      if (r.minValue != null) entries.push({labelKey: 'ValueConstraint.Rules.MinValue', value: String(r.minValue)});
      if (r.maxValue != null) entries.push({labelKey: 'ValueConstraint.Rules.MaxValue', value: String(r.maxValue)});
      const decimalPlaces = r.decimalPlaces ?? r.decimalPlace;
      if (decimalPlaces != null) {
        entries.push({labelKey: 'ValueConstraint.Rules.DecimalPlace', value: String(decimalPlaces)});
      }
      const unit = r.unit || r.unitOfMeasure;
      if (unit) entries.push({labelKey: 'ValueConstraint.Rules.UnitOfMeasure', value: unit});
    } else if (this.datatype === 'xsd:date' || this.datatype === 'xsd:time' || this.datatype === 'xsd:dateTime') {
      const temporalType = r.temporalType || this.datatype;
      const typeKey = TEMPORAL_TYPE_KEYS[temporalType];
      if (typeKey) {
        entries.push({labelKey: 'ValueConstraint.Rules.TemporalType', valueKey: typeKey});
      } else {
        entries.push({labelKey: 'ValueConstraint.Rules.TemporalType', value: temporalType, code: true});
      }
      const granularity = r.granularity || r.temporalGranularity;
      if (granularity) {
        entries.push(this.granularityEntry('ValueConstraint.Rules.TemporalGranularity', granularity));
      }
      if (r.timezoneEnabled != null) {
        entries.push({
          labelKey: 'ValueConstraint.Rules.TimezoneEnabled',
          valueKey: r.timezoneEnabled ? 'ValueConstraint.Rules.Yes' : 'ValueConstraint.Rules.No',
        });
      }
    } else if (this.datatype === 'xsd:duration') {
      if (r.coarsestGranularity) {
        entries.push(this.granularityEntry('ValueConstraint.Rules.CoarsestGranularity', r.coarsestGranularity));
      }
      if (r.finestGranularity) {
        entries.push(this.granularityEntry('ValueConstraint.Rules.FinestGranularity', r.finestGranularity));
      }
      if (r.minValue != null) entries.push({labelKey: 'ValueConstraint.Rules.MinValue', value: String(r.minValue), code: true});
      if (r.maxValue != null) entries.push({labelKey: 'ValueConstraint.Rules.MaxValue', value: String(r.maxValue), code: true});
    }
    if (r.defaultValue != null && r.defaultValue !== '') {
      const formatted = typeof r.defaultValue === 'object' ? JSON.stringify(r.defaultValue) : String(r.defaultValue);
      entries.push({labelKey: 'ValueConstraint.Rules.DefaultValue', value: formatted, code: true});
    }
    return entries;
  }

  get annotationEntries(): AnnotationEntry[] {
    const raw = this.valueConstraint._annotations;
    if (!raw || typeof raw !== 'object') return [];
    const entries: AnnotationEntry[] = [];
    for (const [predicate, val] of Object.entries(raw)) {
      if (val && typeof val === 'object' && '@id' in (val as Record<string, unknown>)) {
        entries.push({predicate, value: String((val as Record<string, unknown>)['@id'])});
      } else if (val && typeof val === 'object' && '@value' in (val as Record<string, unknown>)) {
        entries.push({predicate, value: String((val as Record<string, unknown>)['@value'])});
      } else if (val != null) {
        entries.push({predicate, value: typeof val === 'object' ? JSON.stringify(val) : String(val)});
      }
    }
    return entries;
  }

  get statusKey(): string | null {
    const status = this.valueConstraint['bibo:status'];
    if (!status) return null;
    return 'FolderContent.Statuses.' + status.replace('bibo:', '');
  }

  toYaml(): string {
    const doc = this.valueConstraint;
    const quote = (value: string) => JSON.stringify(value);
    const lines: string[] = ['type: value-constraint'];
    if (doc['schema:name']) lines.push(`name: ${quote(doc['schema:name'])}`);
    if (doc['schema:description']) lines.push(`description: ${quote(doc['schema:description'])}`);
    if (doc['schema:identifier']) lines.push(`identifier: ${quote(doc['schema:identifier'])}`);
    if (doc['@id']) lines.push(`id: ${quote(doc['@id'])}`);
    if (doc['bibo:status']) lines.push(`status: ${doc['bibo:status'].replace(/^bibo:/, '')}`);
    if (doc['pav:version']) lines.push(`version: ${quote(doc['pav:version'])}`);
    if (doc['schema:schemaVersion']) lines.push(`modelVersion: ${quote(doc['schema:schemaVersion'])}`);
    if (doc['skos:prefLabel']) lines.push(`prefLabel: ${quote(doc['skos:prefLabel'])}`);
    if (Array.isArray(doc['skos:altLabel']) && doc['skos:altLabel'].length > 0) {
      lines.push('altLabels:');
      for (const alt of doc['skos:altLabel']) lines.push(`  - ${quote(alt)}`);
    }

    const r = this.rules;
    if (r.datatype) lines.push(`datatype: ${r.datatype}`);
    if (r.datatype === 'xsd:string') {
      if (r.minLength != null) lines.push(`minLength: ${r.minLength}`);
      if (r.maxLength != null) lines.push(`maxLength: ${r.maxLength}`);
      if (r.regex) lines.push(`regex: ${quote(r.regex)}`);
    } else if (
      r.datatype === 'xsd:decimal' ||
      r.datatype === 'xsd:integer' ||
      r.datatype === 'xsd:int' ||
      r.datatype === 'xsd:long' ||
      r.datatype === 'xsd:float' ||
      r.datatype === 'xsd:double'
    ) {
      const unit = r.unit || r.unitOfMeasure;
      const decimalPlaces = r.decimalPlaces ?? r.decimalPlace;
      if (unit) lines.push(`unit: ${quote(unit)}`);
      if (r.minValue != null) lines.push(`minValue: ${r.minValue}`);
      if (r.maxValue != null) lines.push(`maxValue: ${r.maxValue}`);
      if (decimalPlaces != null) lines.push(`decimalPlaces: ${decimalPlaces}`);
    } else if (r.datatype === 'xsd:date' || r.datatype === 'xsd:time' || r.datatype === 'xsd:dateTime') {
      const granularity = r.granularity || r.temporalGranularity;
      if (granularity) lines.push(`granularity: ${granularity}`);
      if (r.timezoneEnabled != null) lines.push(`timezoneEnabled: ${r.timezoneEnabled}`);
    } else if (r.datatype === 'xsd:duration') {
      if (r.coarsestGranularity) lines.push(`coarsestGranularity: ${r.coarsestGranularity}`);
      if (r.finestGranularity) lines.push(`finestGranularity: ${r.finestGranularity}`);
      if (r.minValue != null) lines.push(`minValue: ${quote(String(r.minValue))}`);
      if (r.maxValue != null) lines.push(`maxValue: ${quote(String(r.maxValue))}`);
    } else if (r.datatype === 'iri') {
      if (r.multipleChoice) lines.push('multipleChoice: true');
      if (r.includeInactive) lines.push('includeInactive: true');
      if (Array.isArray(r.values) && r.values.length > 0) {
        lines.push('values:');
        for (const entry of r.values) this.writeCodedEntry(lines, entry, '  ');
        if (Array.isArray(r.exclude) && r.exclude.length > 0) {
          lines.push('exclude:');
          for (const entry of r.exclude) this.writeCodedEntry(lines, entry, '  ');
        }
      } else {
        const writeSources = (kind: string, items?: ControlledTermSource[]) => {
          if (!Array.isArray(items)) return;
          for (const item of items) {
            const uri = item.uri || item['@id'] || item.sourceUri;
            const common = {
              type: kind, sourceSystem: item.sourceSystem, sourceIri: item.iri, links: item.links,
              version: item.version || (item.ontologyVersion ? {id: item.ontologyVersion} : undefined),
            };
            const entry: ValueConstraintCodedEntry = kind === 'class'
              ? {...common, termType: item.type === 'Value' ? 'value' : 'class', sourceAcronym: item.source,
                termIri: uri, termLabel: item.prefLabel || item.label,
                termDisplayLabel: item.label !== item.prefLabel ? item.label : undefined}
              : kind === 'branch'
                ? {...common, sourceAcronym: item.acronym, sourceName: item.source, termBaseIri: uri,
                  termBaseLabel: item.name, termMaxDepth: item.maxDepth, operator: item.operator}
                : {...common, sourceAcronym: item.acronym, sourceName: item.name, sourceUri: uri,
                  termCount: item.numTerms, exclusions: item.exclusions};
            this.writeCodedEntry(lines, entry, '  ');
          }
        };
        if (this.controlledTermRows.length > 0) {
          lines.push('values:');
          writeSources('ontology', r.ontologies);
          writeSources('branch', r.branches);
          writeSources('class', r.classes);
        }
      }
    }
    if (r.defaultValue != null && r.defaultValue !== '') {
      if (typeof r.defaultValue === 'boolean' || typeof r.defaultValue === 'number') {
        lines.push(`defaultValue: ${r.defaultValue}`);
      } else if (typeof r.defaultValue === 'string') {
        lines.push(`defaultValue: ${quote(r.defaultValue)}`);
      } else {
        lines.push(`defaultValue: ${JSON.stringify(r.defaultValue)}`);
      }
    }
    if (this.annotationEntries.length > 0) {
      lines.push('annotations:');
      for (const ann of this.annotationEntries) {
        lines.push(`  ${quote(ann.predicate)}: ${quote(ann.value)}`);
      }
    }
    return lines.join('\n') + '\n';
  }

  /** Writes one coded entry as a YAML list item whose dash sits at `indent`. */
  private writeCodedEntry(lines: string[], entry: ValueConstraintCodedEntry, indent: string): void {
    if (!entry || typeof entry !== 'object' || !entry.type) return;
    const quote = (value: string) => JSON.stringify(value);
    const pad = indent + '  ';
    lines.push(indent + '- type: ' + (entry.type === 'class' ? 'term' : entry.type));
    if (entry.type === 'reference') {
      if (entry.id) lines.push(`${pad}id: ${quote(entry.id)}`);
      if (typeof entry.version === 'string') lines.push(`${pad}version: ${quote(entry.version)}`);
      return;
    }
    if (entry.type === 'intersection') {
      if (Array.isArray(entry.of) && entry.of.length > 0) {
        lines.push(`${pad}of:`);
        for (const operand of entry.of) this.writeCodedEntry(lines, operand, pad + '  ');
      }
      return;
    }
    if (entry.type === 'class' && entry.termType === 'value') {
      if (entry.version || entry.sourceIri || entry.sourceSystem) {
        throw new Error('Cannot export a listed value with vocabulary metadata at ' + entry.termIri);
      }
      if (entry.sourceAcronym && entry.sourceAcronym !== 'CEDAR') lines.push(pad + 'source: ' + quote(entry.sourceAcronym));
    } else {
      lines.push(pad + 'vocabulary:');
      const nested = pad + '  ';
      if (entry.sourceAcronym) lines.push(nested + 'acronym: ' + quote(entry.sourceAcronym));
      lines.push(nested + 'system: ' + quote(entry.sourceSystem?.trim() ? entry.sourceSystem : 'bioportal'));
      if (entry.sourceName) lines.push(nested + 'name: ' + quote(entry.sourceName));
      if (entry.sourceIri) lines.push(nested + 'iri: ' + quote(entry.sourceIri));
      if (entry.sourceUri) lines.push(nested + 'serviceUri: ' + quote(entry.sourceUri));
      if (entry.version && typeof entry.version === 'object' && entry.version.id) {
        lines.push(`${nested}version:`);
        lines.push(`${nested}  id: ${quote(entry.version.id)}`);
        if (entry.version.effectiveDate) lines.push(`${nested}  effectiveDate: ${quote(entry.version.effectiveDate)}`);
        if (entry.version.declaredVersion) {
          lines.push(`${nested}  declaredVersion: ${quote(entry.version.declaredVersion)}`);
        }
      }
    }
    if (entry.links) lines.push(pad + 'links: ' + JSON.stringify(entry.links));
    if (entry.termIri) lines.push(`${pad}termIri: ${quote(entry.termIri)}`);
    if (entry.termLabel) lines.push(`${pad}termLabel: ${quote(entry.termLabel)}`);
    if (entry.termDisplayLabel) lines.push(`${pad}termDisplayLabel: ${quote(entry.termDisplayLabel)}`);
    if (entry.termBaseIri) lines.push(`${pad}termBaseIri: ${quote(entry.termBaseIri)}`);
    if (entry.termBaseLabel) lines.push(`${pad}termBaseLabel: ${quote(entry.termBaseLabel)}`);
    if (entry.termMaxDepth != null) lines.push(`${pad}termMaxDepth: ${entry.termMaxDepth}`);
    if (entry.termCount != null) lines.push(`${pad}termCount: ${entry.termCount}`);
    if (entry.operator) lines.push(`${pad}operator: ${entry.operator}`);
    if (Array.isArray(entry.exclusions) && entry.exclusions.length > 0) {
      lines.push(`${pad}exclusions:`);
      for (const ex of entry.exclusions) lines.push(`${pad}  - ${quote(ex)}`);
    }
  }

  /** A stored date as a reader writes one. */
  date(value: unknown): string {
    return displayDate(value, this.translate.getCurrentLang());
  }

  downloadJson(): void {
    saveFile(JsonSourcePolicy.stringify(this.valueConstraint, 2), 'application/json', `${this.stem()}.json`);
  }

  downloadYaml(): void {
    this.yamlError = false;
    try {
      saveFile(this.toYaml(), 'application/yaml;charset=utf-8', `${this.stem()}.yaml`);
    } catch {
      this.yamlError = true;
    }
  }

  /** The value constraint's own name and its kind. */
  private stem(): string {
    return `${fileStem(this.valueConstraint['schema:name'])}-value-constraint`;
  }
}
