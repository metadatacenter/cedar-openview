import {ChangeDetectionStrategy, Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import type {JsonNode} from 'cedar-model-typescript-library';
import {globalAppConfig} from '../../../../../environments/global-app-config';
import {resourcePathId} from '../../../../resource-address';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {DataStoreService} from '../../../../services/data-store.service';
import {RestApiUrlService} from '../../../../services/rest-api-url.service';
import {
  ControlledTermSource,
  ValueConstraintArtifact,
  ValueConstraintRulesDocument,
} from '../../../../shared/model/value-constraint.model';
import {CedarPageComponent} from '../../../shared/components/base/cedar-page-component.component';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {DataHandlerDataStatus} from '../../../shared/model/data-handler-data-status.model';

export interface ControlledTermRow {
  kind: 'ontology' | 'branch' | 'class' | 'valueSet';
  label: string;
  iri: string;
  scope: string;
  exclusions: string[];
}

export interface RuleEntry {
  labelKey: string;
  value: string;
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
      if (r.numberType) entries.push({labelKey: 'ValueConstraint.Rules.NumberType', value: r.numberType, code: true});
      if (r.minValue != null) entries.push({labelKey: 'ValueConstraint.Rules.MinValue', value: String(r.minValue)});
      if (r.maxValue != null) entries.push({labelKey: 'ValueConstraint.Rules.MaxValue', value: String(r.maxValue)});
      if (r.decimalPlace != null) {
        entries.push({labelKey: 'ValueConstraint.Rules.DecimalPlace', value: String(r.decimalPlace)});
      }
      if (r.unitOfMeasure) entries.push({labelKey: 'ValueConstraint.Rules.UnitOfMeasure', value: r.unitOfMeasure});
    } else if (this.datatype === 'xsd:date' || this.datatype === 'xsd:time' || this.datatype === 'xsd:dateTime') {
      if (r.temporalType) entries.push({labelKey: 'ValueConstraint.Rules.TemporalType', value: r.temporalType, code: true});
      if (r.temporalGranularity) {
        entries.push({labelKey: 'ValueConstraint.Rules.TemporalGranularity', value: r.temporalGranularity});
      }
      if (r.timezoneEnabled != null) {
        entries.push({
          labelKey: 'ValueConstraint.Rules.TimezoneEnabled',
          value: r.timezoneEnabled ? 'true' : 'false',
        });
      }
    } else if (this.datatype === 'xsd:duration') {
      if (r.coarsestGranularity) {
        entries.push({labelKey: 'ValueConstraint.Rules.CoarsestGranularity', value: r.coarsestGranularity});
      }
      if (r.finestGranularity) {
        entries.push({labelKey: 'ValueConstraint.Rules.FinestGranularity', value: r.finestGranularity});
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

  async toYaml(): Promise<string | null> {
    if (!this.valueConstraint) return null;
    const {CedarYamlWriters, JsonValueConstraintReader} = await import('cedar-model-typescript-library');
    const readerResult = JsonValueConstraintReader.getStrict().readFromObject(
      this.valueConstraint as unknown as JsonNode,
    );
    return CedarYamlWriters.getStrict().getValueConstraintWriter().getAsYamlString(readerResult.valueConstraint);
  }

  async downloadYaml(): Promise<void> {
    this.yamlError = false;
    try {
      const yaml = await this.toYaml();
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
