import {ChangeDetectionStrategy, Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {globalAppConfig} from '../../../../../environments/global-app-config';
import {resourcePathId} from '../../../../resource-address';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {DataStoreService} from '../../../../services/data-store.service';
import {RestApiUrlService} from '../../../../services/rest-api-url.service';
import {
  ControlledTermSource,
  ValueConstraintArtifact,
  ValueConstraintCodedEntry,
  ValueConstraintRulesDocument,
} from '../../../../shared/model/value-constraint.model';
import {CedarPageComponent} from '../../../shared/components/base/cedar-page-component.component';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {DataHandlerDataStatus} from '../../../shared/model/data-handler-data-status.model';

const BIOPORTAL_ONTOLOGY_PREFIX = 'https://data.bioontology.org/ontologies/';
const KNOWN_GRANULARITIES = new Set(['year', 'month', 'day', 'hour', 'minute', 'second', 'decimalSecond']);
const TEMPORAL_TYPE_KEYS: Record<string, string> = {
  'xsd:date': 'ValueConstraint.TemporalTypes.date',
  'xsd:time': 'ValueConstraint.TemporalTypes.time',
  'xsd:dateTime': 'ValueConstraint.TemporalTypes.dateTime',
};

export interface ControlledTermRow {
  kind: 'ontology' | 'branch' | 'class' | 'valueSet';
  label: string;
  iri: string;
  scope: string;
  exclusions: string[];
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

@Component({
  selector: 'app-value-constraint',
  templateUrl: './value-constraint.component.html',
  styleUrls: ['./value-constraint.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ValueConstraintComponent extends CedarPageComponent implements OnInit {
  valueConstraintId: string | null = null;
  valueConstraint?: ValueConstraintArtifact;
  artifactStatus: number | null = null;
  cedarLink?: string;
  downloadJsonUrl = '';
  yamlError = false;

  constructor(
    router: Router,
    route: ActivatedRoute,
    dataStore: DataStoreService,
    dataHandler: DataHandlerService,
    private restApiUrl: RestApiUrlService,
  ) {
    super(router, route, dataStore, dataHandler);
  }

  ngOnInit() {
    this.route.paramMap.subscribe((params) => this.show(params.get('valueConstraintId')));
  }

  private show(valueConstraintId: string | null) {
    this.initDataHandler();
    this.valueConstraintId = valueConstraintId;
    this.valueConstraint = undefined;
    this.artifactStatus = null;
    this.yamlError = false;
    const rawId = valueConstraintId ?? '';
    const base = (globalAppConfig.designerUrl || globalAppConfig.cedarUrl).replace(/\/?$/, '/');
    this.cedarLink = base + 'value-constraints/edit/' + encodeURIComponent(resourcePathId(rawId));
    this.downloadJsonUrl = rawId ? this.restApiUrl.valueConstraintDownload(rawId) : '';
    this.dataHandler
      .requireId(DataHandlerDataId.VALUE_CONSTRAINT, rawId)
      .load(
        () => this.dataLoadedCallback(),
        (error: any, dataStatus: DataHandlerDataStatus) => this.dataErrorCallback(error, dataStatus),
      );
  }

  private dataLoadedCallback() {
    this.valueConstraint = this.dataStore.getValueConstraint(this.valueConstraintId ?? '');
    this.contentRendered();
  }

  private dataErrorCallback(error: any, _dataStatus: DataHandlerDataStatus) {
    this.artifactStatus = error.status;
    this.contentRendered();
  }

  get rules(): ValueConstraintRulesDocument {
    return this.valueConstraint?._valueConstraints ?? {};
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

  get controlledTermRows(): ControlledTermRow[] {
    if (!this.isControlledTerm) return [];
    const rows: ControlledTermRow[] = [];
    if (Array.isArray(this.rules.values) && this.rules.values.length > 0) {
      for (const entry of this.rules.values) {
        const row = this.codedEntryToRow(entry);
        if (row) rows.push(row);
      }
      return rows;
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
        else if (item.source && item.source !== label) scopeParts.push(item.source);
        if (item.maxDepth != null) scopeParts.push(`maxDepth: ${item.maxDepth}`);
        if (item.ontologyVersion) scopeParts.push(`v${item.ontologyVersion}`);
        const exclusions = Array.isArray(item.exclusions)
          ? item.exclusions.filter((ex): ex is string => typeof ex === 'string' && ex.length > 0)
          : [];
        rows.push({
          kind,
          label,
          iri,
          scope: scopeParts.join(' · '),
          exclusions,
        });
      }
    };
    pushRows('ontology', this.rules.ontologies);
    pushRows('branch', this.rules.branches);
    pushRows('class', this.rules.classes);
    pushRows('valueSet', this.rules.valueSets);
    return rows;
  }

  private codedEntryToRow(entry: ValueConstraintCodedEntry): ControlledTermRow | null {
    const kind = entry.type;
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
      iri =
        entry.sourceIri ||
        entry.sourceUri ||
        (entry.sourceAcronym ? BIOPORTAL_ONTOLOGY_PREFIX + entry.sourceAcronym : '');
      label = entry.sourceName || entry.sourceAcronym || iri;
      if (entry.sourceAcronym && entry.sourceAcronym !== label) scopeParts.push(entry.sourceAcronym);
    } else if (kind === 'branch') {
      iri = entry.termBaseIri || '';
      label = entry.termBaseLabel || iri || entry.sourceName || entry.sourceAcronym || '';
      const source = entry.sourceAcronym || entry.sourceName;
      if (source && source !== label) scopeParts.push(source);
      if (entry.termMaxDepth != null && entry.termMaxDepth > 0) {
        scopeParts.push(`maxDepth: ${entry.termMaxDepth}`);
      }
    } else {
      iri = entry.termIri || '';
      label = entry.termDisplayLabel || entry.termLabel || iri;
      const source = entry.sourceAcronym || entry.sourceName;
      if (source && source !== label) scopeParts.push(source);
    }

    if (entry.sourceSystem) scopeParts.push(entry.sourceSystem);
    if (versionLabel) scopeParts.push(versionLabel);

    return {
      kind,
      label,
      iri,
      scope: scopeParts.join(' · '),
      exclusions,
    };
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
    const raw = this.valueConstraint?._annotations;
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
    const status = this.valueConstraint?.['bibo:status'];
    if (!status) return null;
    return 'FolderContent.Statuses.' + status.replace('bibo:', '');
  }

  toYaml(): string | null {
    const doc = this.valueConstraint;
    if (!doc) return null;
    const quote = (value: string) => JSON.stringify(value);
    const lines: string[] = ['type: value-constraint'];
    if (doc['schema:name']) lines.push(`name: ${quote(doc['schema:name'])}`);
    if (doc['schema:description']) lines.push(`description: ${quote(doc['schema:description'])}`);
    if (doc['schema:identifier']) lines.push(`identifier: ${quote(doc['schema:identifier'])}`);
    if (doc['@id']) lines.push(`id: ${quote(doc['@id'])}`);
    if (doc['bibo:status']) lines.push(`status: ${doc['bibo:status'].replace(/^bibo:/, '')}`);
    if (doc['pav:version']) lines.push(`version: ${doc['pav:version']}`);
    if (doc['schema:schemaVersion']) lines.push(`modelVersion: ${doc['schema:schemaVersion']}`);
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
      if (Array.isArray(r.values) && r.values.length > 0) {
        lines.push('values:');
        for (const entry of r.values) {
          if (!entry.type) continue;
          lines.push(`  - type: ${entry.type}`);
          if (entry.sourceSystem) lines.push(`    sourceSystem: ${quote(entry.sourceSystem)}`);
          if (entry.sourceAcronym) lines.push(`    sourceAcronym: ${quote(entry.sourceAcronym)}`);
          if (entry.sourceName) lines.push(`    sourceName: ${quote(entry.sourceName)}`);
          if (entry.sourceIri) lines.push(`    sourceIri: ${quote(entry.sourceIri)}`);
          if (entry.sourceUri) lines.push(`    sourceUri: ${quote(entry.sourceUri)}`);
          if (entry.termIri) lines.push(`    termIri: ${quote(entry.termIri)}`);
          if (entry.termType) lines.push(`    termType: ${quote(entry.termType)}`);
          if (entry.termLabel) lines.push(`    termLabel: ${quote(entry.termLabel)}`);
          if (entry.termDisplayLabel) lines.push(`    termDisplayLabel: ${quote(entry.termDisplayLabel)}`);
          if (entry.termBaseIri) lines.push(`    termBaseIri: ${quote(entry.termBaseIri)}`);
          if (entry.termBaseLabel) lines.push(`    termBaseLabel: ${quote(entry.termBaseLabel)}`);
          if (entry.termMaxDepth != null) lines.push(`    termMaxDepth: ${entry.termMaxDepth}`);
          if (entry.termCount != null) lines.push(`    termCount: ${entry.termCount}`);
          if (entry.version && typeof entry.version === 'object' && entry.version.id) {
            lines.push('    version:');
            lines.push(`      id: ${quote(entry.version.id)}`);
            if (entry.version.effectiveDate) lines.push(`      effectiveDate: ${quote(entry.version.effectiveDate)}`);
            if (entry.version.declaredVersion) {
              lines.push(`      declaredVersion: ${quote(entry.version.declaredVersion)}`);
            }
          }
          if (Array.isArray(entry.exclusions) && entry.exclusions.length > 0) {
            lines.push('    exclusions:');
            for (const ex of entry.exclusions) lines.push(`      - ${quote(ex)}`);
          }
        }
      } else {
        const writeSources = (kind: string, items?: ControlledTermSource[]) => {
          if (!Array.isArray(items)) return;
          for (const item of items) {
            lines.push(`  - type: ${kind}`);
            const uri = item.uri || item['@id'] || item.sourceUri;
            if (uri) lines.push(`    iri: ${quote(uri)}`);
            const label = item.prefLabel || item.label || item.name;
            if (label) lines.push(`    label: ${quote(label)}`);
            if (item.acronym) lines.push(`    acronym: ${quote(item.acronym)}`);
            else if (item.source) lines.push(`    acronym: ${quote(item.source)}`);
            if (item.maxDepth != null) lines.push(`    maxDepth: ${item.maxDepth}`);
            if (item.ontologyVersion) lines.push(`    ontologyVersion: ${quote(item.ontologyVersion)}`);
            if (Array.isArray(item.exclusions) && item.exclusions.length > 0) {
              lines.push('    exclusions:');
              for (const ex of item.exclusions) lines.push(`      - ${quote(ex)}`);
            }
          }
        };
        if (this.controlledTermRows.length > 0) {
          lines.push('values:');
          writeSources('ontology', r.ontologies);
          writeSources('branch', r.branches);
          writeSources('class', r.classes);
          writeSources('valueSet', r.valueSets);
        }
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

  downloadYaml(): void {
    this.yamlError = false;
    try {
      const yaml = this.toYaml();
      if (!yaml) return;
      const slug = (this.valueConstraint?.['schema:name'] || 'value-constraint')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'value-constraint';
      const blob = new Blob([yaml], {type: 'application/yaml;charset=utf-8'});
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${slug}.yaml`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      this.yamlError = true;
    }
  }
}
