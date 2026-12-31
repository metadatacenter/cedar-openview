import {CommonModule} from '@angular/common';
import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {provideRouter, RouterLink} from '@angular/router';
import {provideTranslateLoader, provideTranslateService, TranslatePipe, TranslateService} from '@ngx-translate/core';
import {vi} from 'vitest';
import {ValueConstraintArtifact} from '../../../../shared/model/value-constraint.model';
import {BundledTranslateLoader} from '../../../../i18n/bundled-translate-loader';
import {MaterialModule} from '../../../material-module';
import {CedarIconDirective} from '../../../shared/directives/cedar-icon.directive';
import {ValueConstraintDetailsComponent} from './value-constraint-details.component';
import {ValueConstraintExpansionComponent} from './value-constraint-expansion.component';

describe('ValueConstraintDetailsComponent', () => {
  const sampleId = 'https://repo.metadatacenter.org/value-constraints/10000000-0000-4000-8000-000000000001';

  const details = (doc: ValueConstraintArtifact) => {
    TestBed.resetTestingModule().configureTestingModule({providers: [provideTranslateService()]});
    const component = TestBed.runInInjectionContext(() => new ValueConstraintDetailsComponent());
    component.valueConstraint = doc;
    return component;
  };

  it('states caDSR as the source of a CDE\'s answers and no source for another list\'s own answer', () => {
    const cadsr = 'https://repo.metadatacenter.org/cadsr/value-domains/2015151/codes/Alive';
    const other = 'https://example.org/values/other';
    const answer = {type: 'class', sourceAcronym: 'LOCAL', termType: 'value'};
    const scopes = (rules: object) => {
      const component = details({'@id': sampleId, _valueConstraints: {datatype: 'iri', ...rules}} as unknown as ValueConstraintArtifact);
      return component.controlledTermRows.map((row) => row.scope);
    };
    expect(scopes({values: [
      {...answer, termIri: cadsr, termLabel: 'ALIVE'},
      {...answer, sourceSystem: 'bioportal', termIri: other, termLabel: 'Other'},
      {...answer, sourceSystem: 'agroportal', termIri: other, termLabel: 'Other'},
    ]})).toEqual(['caDSR', '', 'LOCAL · AgroPortal']);
    expect(scopes({classes: [
      {uri: cadsr, source: 'LOCAL', type: 'Value', prefLabel: 'ALIVE'},
      {uri: other, source: 'LOCAL', type: 'Value', prefLabel: 'Other'},
    ]})).toEqual(['caDSR', '']);
  });

  it('exports listed answers without a vocabulary and refuses to drop a stored pin', () => {
    const doc = (extra: object) => details({
      '@id': sampleId, 'schema:name': 'Study answers',
      _valueConstraints: {datatype: 'iri', values: [
        {type: 'class', termType: 'value', termIri: 'urn:test:other', termLabel: 'Other', sourceAcronym: 'Study', ...extra},
      ]},
    } as unknown as ValueConstraintArtifact);
    const yaml = doc({}).toYaml();
    expect(yaml).toContain('source: "Study"');
    expect(yaml).not.toContain('vocabulary:');
    expect(() => doc({version: {id: 'release'}}).toYaml()).toThrow('urn:test:other');
  });

  it('summarizes the rules of a text value constraint and serializes YAML', () => {
    const doc = {
      '@id': sampleId,
      '@type': 'https://schema.metadatacenter.org/core/ValueConstraint',
      'schema:schemaVersion': '1.7.0',
      'schema:name': 'Specimen code',
      'schema:description': 'Starts with SP-',
      'pav:version': '1.0.0',
      'bibo:status': 'bibo:published',
      _valueConstraints: {
        datatype: 'xsd:string',
        minLength: 6,
        maxLength: 16,
        regex: '^SP-[A-Z0-9]+$',
      },
    } as unknown as ValueConstraintArtifact;

    const component = details(doc);

    expect(component.datatype).toBe('xsd:string');
    expect(component.datatypeLabelKey).toBe('ValueConstraint.Datatypes.Text');
    expect(component.ruleEntries).toEqual([
      {labelKey: 'ValueConstraint.Rules.MinLength', value: '6'},
      {labelKey: 'ValueConstraint.Rules.MaxLength', value: '16'},
      {labelKey: 'ValueConstraint.Rules.Regex', value: '^SP-[A-Z0-9]+$', code: true},
    ]);

    const yaml = component.toYaml();
    expect(yaml).toContain('type: value-constraint');
    expect(yaml).toContain('datatype: xsd:string');
    expect(yaml).toContain('minLength: 6');
    expect(yaml).toContain('regex: "^SP-[A-Z0-9]+$"');
  });

  it('extracts controlled-term sources including branch depth, ontology version, and exclusions', () => {
    const doc = {
      '@id': sampleId,
      '@type': 'https://schema.metadatacenter.org/core/ValueConstraint',
      'schema:schemaVersion': '1.7.0',
      'schema:name': 'Epithelial cell types',
      'schema:description': 'CL branch',
      'pav:version': '1.0.0',
      'bibo:status': 'bibo:published',
      _valueConstraints: {
        datatype: 'iri',
        multipleChoice: true,
        ontologies: [
          {
            acronym: 'CL',
            name: 'Cell Ontology',
            uri: 'https://data.bioontology.org/ontologies/CL',
            ontologyVersion: '2026-01',
            exclusions: ['http://purl.obolibrary.org/obo/CL_0000000'],
          },
        ],
        branches: [
          {
            source: 'CL',
            name: 'epithelial cell',
            uri: 'http://purl.obolibrary.org/obo/CL_0000066',
            maxDepth: 2,
          },
        ],
      },
      _annotations: {
        'http://www.w3.org/2000/01/rdf-schema#comment': {'@value': 'Curated subset'},
      },
    } as unknown as ValueConstraintArtifact;

    const component = details(doc);

    expect(component.isControlledTerm).toBe(true);
    expect(component.controlledTermRows).toEqual([
      {
        kind: 'ontology',
        label: 'Cell Ontology',
        iri: 'https://data.bioontology.org/ontologies/CL',
        scope: 'CL · v2026-01',
        exclusions: ['http://purl.obolibrary.org/obo/CL_0000000'],
      },
      {
        kind: 'branch',
        label: 'epithelial cell',
        iri: 'http://purl.obolibrary.org/obo/CL_0000066',
        scope: 'CL',
        maxDepth: 2,
        exclusions: [],
      },
    ]);
    expect(component.annotationEntries).toEqual([
      {predicate: 'http://www.w3.org/2000/01/rdf-schema#comment', value: 'Curated subset'},
    ]);
  });

  it('extracts standalone temporal, numeric, duration, and coded-entry IRI rules and serializes YAML', () => {
    const temporalDoc = {
      '@id': sampleId,
      '@type': 'https://schema.metadatacenter.org/core/ValueConstraint',
      'schema:schemaVersion': '1.7.0',
      'schema:name': 'CT_Temporal',
      _valueConstraints: {
        datatype: 'xsd:dateTime',
        granularity: 'minute',
        timezoneEnabled: true,
      },
    } as unknown as ValueConstraintArtifact;

    const temporal = details(temporalDoc);
    expect(temporal.datatypeLabelKey).toBe('ValueConstraint.Datatypes.Temporal');
    expect(temporal.ruleEntries).toEqual([
      {labelKey: 'ValueConstraint.Rules.TemporalType', valueKey: 'ValueConstraint.TemporalTypes.dateTime'},
      {labelKey: 'ValueConstraint.Rules.TemporalGranularity', valueKey: 'ValueConstraint.Granularities.minute'},
      {labelKey: 'ValueConstraint.Rules.TimezoneEnabled', valueKey: 'ValueConstraint.Rules.Yes'},
    ]);
    expect(temporal.toYaml()).toContain('granularity: minute');
    expect(temporal.toYaml()).toContain('timezoneEnabled: true');

    const numericDoc = {
      '@id': sampleId,
      '@type': 'https://schema.metadatacenter.org/core/ValueConstraint',
      'schema:schemaVersion': '1.7.0',
      'schema:name': 'Blood glucose',
      _valueConstraints: {
        datatype: 'xsd:decimal',
        minValue: 0,
        maxValue: 500,
        decimalPlaces: 2,
        unit: 'mg/dL',
      },
    } as unknown as ValueConstraintArtifact;

    const numeric = details(numericDoc);
    expect(numeric.ruleEntries).toEqual([
      {labelKey: 'ValueConstraint.Rules.NumberType', value: 'xsd:decimal', code: true},
      {labelKey: 'ValueConstraint.Rules.MinValue', value: '0'},
      {labelKey: 'ValueConstraint.Rules.MaxValue', value: '500'},
      {labelKey: 'ValueConstraint.Rules.DecimalPlace', value: '2'},
      {labelKey: 'ValueConstraint.Rules.UnitOfMeasure', value: 'mg/dL'},
    ]);
    expect(numeric.toYaml()).toContain('unit: "mg/dL"');
    expect(numeric.toYaml()).toContain('decimalPlaces: 2');

    const durationDoc = {
      '@id': sampleId,
      '@type': 'https://schema.metadatacenter.org/core/ValueConstraint',
      'schema:schemaVersion': '1.7.0',
      'schema:name': 'Follow-up window',
      _valueConstraints: {
        datatype: 'xsd:duration',
        coarsestGranularity: 'month',
        finestGranularity: 'day',
        minValue: 'P1D',
        maxValue: 'P6M',
      },
    } as unknown as ValueConstraintArtifact;

    const duration = details(durationDoc);
    expect(duration.ruleEntries).toEqual([
      {labelKey: 'ValueConstraint.Rules.CoarsestGranularity', valueKey: 'ValueConstraint.Granularities.month'},
      {labelKey: 'ValueConstraint.Rules.FinestGranularity', valueKey: 'ValueConstraint.Granularities.day'},
      {labelKey: 'ValueConstraint.Rules.MinValue', value: 'P1D', code: true},
      {labelKey: 'ValueConstraint.Rules.MaxValue', value: 'P6M', code: true},
    ]);
    expect(duration.toYaml()).toContain('coarsestGranularity: month');
    expect(duration.toYaml()).toContain('finestGranularity: day');

    const codedDoc = {
      '@id': sampleId,
      '@type': 'https://schema.metadatacenter.org/core/ValueConstraint',
      'schema:schemaVersion': '1.7.0',
      'schema:name': 'Coded cells',
      _valueConstraints: {
        datatype: 'iri',
        values: [
          {
            type: 'ontology',
            sourceAcronym: 'CL',
            sourceName: 'Cell Ontology',
            sourceUri: 'https://data.bioontology.org/ontologies/CL',
            version: {id: '2026-01', declaredVersion: 'v2026-01'},
            exclusions: ['http://purl.obolibrary.org/obo/CL_0000000'],
          },
          {
            type: 'branch',
            sourceAcronym: 'CL',
            sourceName: 'Cell Ontology',
            termBaseIri: 'http://purl.obolibrary.org/obo/CL_0000066',
            termBaseLabel: 'epithelial cell',
            termMaxDepth: 2,
          },
          {
            type: 'class',
            sourceAcronym: 'CL',
            termIri: 'http://purl.obolibrary.org/obo/CL_0000084',
            termLabel: 'T cell',
          },
        ],
      },
    } as unknown as ValueConstraintArtifact;

    const coded = details(codedDoc);
    expect(coded.controlledTermRows).toEqual([
      {
        kind: 'ontology',
        label: 'Cell Ontology',
        iri: 'https://data.bioontology.org/ontologies/CL',
        scope: 'CL · v2026-01',
        exclusions: ['http://purl.obolibrary.org/obo/CL_0000000'],
      },
      {
        kind: 'branch',
        label: 'epithelial cell',
        iri: 'http://purl.obolibrary.org/obo/CL_0000066',
        scope: 'CL',
        maxDepth: 2,
        exclusions: [],
      },
      {
        kind: 'class',
        label: 'T cell',
        iri: 'http://purl.obolibrary.org/obo/CL_0000084',
        scope: 'CL',
        exclusions: [],
      },
    ]);
    const codedYaml = coded.toYaml();
    expect(codedYaml).toContain('acronym: "CL"');
    expect(codedYaml).toContain('termBaseIri: "http://purl.obolibrary.org/obo/CL_0000066"');
    expect(codedYaml).toContain('termIri: "http://purl.obolibrary.org/obo/CL_0000084"');
  });

  it('shows an ontology operand by its IRI, else its stated address, and derives no address from its acronym', () => {
    const operand = {type: 'ontology', sourceAcronym: 'CL', sourceName: 'Cell Ontology'};
    const rowFor = (entry: Record<string, unknown>) => {
      const doc = {
        '@id': sampleId,
        '@type': 'https://schema.metadatacenter.org/core/ValueConstraint',
        'schema:schemaVersion': '1.7.0',
        'schema:name': 'Cells',
        _valueConstraints: {datatype: 'iri', values: [entry]},
      } as unknown as ValueConstraintArtifact;
      const component = details(doc);
      return component.controlledTermRows[0];
    };

    expect(rowFor(operand)).toEqual({kind: 'ontology', label: 'Cell Ontology', iri: '', scope: 'CL', exclusions: []});
    expect(rowFor({...operand, sourceIri: 'http://purl.obolibrary.org/obo/cl.owl'}).iri).toBe(
      'http://purl.obolibrary.org/obo/cl.owl',
    );
    expect(rowFor({...operand, sourceUri: 'https://data.bioontology.org/ontologies/CL'}).iri).toBe(
      'https://data.bioontology.org/ontologies/CL',
    );
  });

  const composedDoc = () => ({
    '@id': sampleId,
    '@type': 'https://schema.metadatacenter.org/core/ValueConstraint',
    'schema:schemaVersion': '1.7.0',
    'schema:name': 'Composed cells',
    _valueConstraints: {
      datatype: 'iri',
      includeInactive: true,
      values: [
        {
          type: 'branch',
          sourceAcronym: 'CL',
          termBaseIri: 'http://purl.obolibrary.org/obo/CL_0000066',
          termBaseLabel: 'epithelial cell',
          operator: 'descendant-leaf',
          termMaxDepth: 3,
        },
        {
          type: 'reference',
          id: 'https://repo.metadatacenter.org/value-constraints/20000000-0000-4000-8000-000000000002',
          version: '1.2.0',
        },
        {
          type: 'intersection',
          of: [
            {type: 'branch', sourceAcronym: 'CL', termBaseIri: 'http://purl.obolibrary.org/obo/CL_0000084', termBaseLabel: 'T cell', operator: 'is-a'},
            {type: 'ontology', sourceAcronym: 'CL', sourceName: 'Cell Ontology', exclusions: ['http://purl.obolibrary.org/obo/CL_0000625']},
          ],
        },
        {type: 'unknown-kind', termIri: 'http://example.org/ignored'},
      ],
      exclude: [
        {type: 'class', sourceAcronym: 'CL', termIri: 'http://purl.obolibrary.org/obo/CL_0000624', termLabel: 'CD4 T cell'},
        {type: 'branch', sourceAcronym: 'CL', termBaseIri: 'http://purl.obolibrary.org/obo/CL_0000236', termBaseLabel: 'B cell', operator: 'descendant-of'},
        {type: 'ontology', sourceAcronym: 'PR'},
        {type: 'reference', id: 'https://repo.metadatacenter.org/value-constraints/30000000-0000-4000-8000-000000000003', version: '2.0.0'},
        {type: 'intersection', of: [
          {type: 'class', termIri: 'http://purl.obolibrary.org/obo/CL_0000000', termLabel: 'cell'},
          {type: 'reference', id: 'https://repo.metadatacenter.org/value-constraints/40000000-0000-4000-8000-000000000004', version: '1.0.0'},
        ]},
      ],
    },
  }) as unknown as ValueConstraintArtifact;

  it('reads composed coded rules: branch operators, references, intersections, exclusions and includeInactive', () => {
    const component = details(composedDoc());

    expect(component.rules.includeInactive).toBe(true);
    expect(component.controlledTermRows).toEqual([
      {
        kind: 'branch',
        label: 'epithelial cell',
        iri: 'http://purl.obolibrary.org/obo/CL_0000066',
        scope: 'CL',
        maxDepth: 3,
        exclusions: [],
        operatorKey: 'ValueConstraint.BranchOperators.descendantLeaf',
      },
      {
        kind: 'reference',
        label: '',
        iri: 'https://repo.metadatacenter.org/value-constraints/20000000-0000-4000-8000-000000000002',
        route: ['/', 'value-constraints', 'https://repo.metadatacenter.org/value-constraints/20000000-0000-4000-8000-000000000002'],
        scope: '',
        refVersion: '1.2.0',
        exclusions: [],
      },
      {
        kind: 'intersection',
        label: '',
        iri: '',
        scope: '',
        exclusions: ['http://purl.obolibrary.org/obo/CL_0000625'],
        operands: [
          {
            kind: 'branch',
            label: 'T cell',
            iri: 'http://purl.obolibrary.org/obo/CL_0000084',
            scope: 'CL',
            exclusions: [],
            operatorKey: 'ValueConstraint.BranchOperators.isA',
          },
          {
            kind: 'ontology',
            label: 'Cell Ontology',
            iri: '',
            scope: 'CL',
            exclusions: ['http://purl.obolibrary.org/obo/CL_0000625'],
          },
        ],
      },
    ]);

    const excluded = component.excludedRows;
    expect(excluded.map((row) => row.kind)).toEqual(['class', 'branch', 'ontology', 'reference', 'intersection']);
    expect(excluded[0]).toMatchObject({label: 'CD4 T cell', iri: 'http://purl.obolibrary.org/obo/CL_0000624'});
    expect(excluded[1].operatorKey).toBe('ValueConstraint.BranchOperators.descendantOf');
    expect(excluded[2]).toMatchObject({label: 'PR', iri: ''});
    expect(excluded[3]).toMatchObject({refVersion: '2.0.0'});
    expect(excluded[4].operands?.map((operand) => operand.kind)).toEqual(['class', 'reference']);

    const yaml = component.toYaml();
    expect(yaml).toContain('includeInactive: true\nvalues:\n');
    expect(yaml).toContain('    operator: descendant-leaf\n');
    expect(yaml).toContain(
      '  - type: reference\n' +
      '    id: "https://repo.metadatacenter.org/value-constraints/20000000-0000-4000-8000-000000000002"\n' +
      '    version: "1.2.0"\n',
    );
    expect(yaml).toContain(
      '  - type: intersection\n' +
      '    of:\n' +
      '      - type: branch\n' +
      '        vocabulary:\n          acronym: "CL"\n          system: "bioportal"\n',
    );
    expect(yaml).toContain('        exclusions:\n          - "http://purl.obolibrary.org/obo/CL_0000625"\n');
    expect(yaml).toContain('exclude:\n  - type: term\n');
    expect(yaml).toContain('    operator: descendant-of\n');
  });

  it('offers the expansion preview only for a controlled-term constraint', () => {
    expect(details(composedDoc()).showExpansionPreview).toBe(true);
    expect(details({
      '@id': sampleId,
      'schema:name': 'Specimen code',
      _valueConstraints: {datatype: 'xsd:string'},
    } as unknown as ValueConstraintArtifact).showExpansionPreview).toBe(false);
  });

  it('saves both formats under the value constraint\'s own name, accents included', async () => {
    const saved: {name: string; content: Blob}[] = [];
    let content: Blob;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      content = blob as Blob;
      return 'blob:saved';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push({name: this.download, content});
    });
    try {
      const doc = {'schema:name': 'Őssejt típus / v2', _valueConstraints: {datatype: 'xsd:string'}};
      const component = details(doc as unknown as ValueConstraintArtifact);
      component.downloadJson();
      component.downloadYaml();
      expect(saved.map(({name}) => name)).toEqual([
        'Őssejt-típus-v2-value-constraint.json', 'Őssejt-típus-v2-value-constraint.yaml',
      ]);
      expect(JSON.parse(await saved[0].content.text())).toEqual(doc);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('includes multipleChoice, defaultValue, and quoted version in YAML and formats boolean/IRI defaults', () => {
    const boolComponent = details({
      '@id': sampleId,
      'schema:name': 'Consent flag',
      'pav:version': '1.0',
      'schema:schemaVersion': '1.7.0',
      _valueConstraints: {datatype: 'xsd:boolean', defaultValue: true},
    } as unknown as ValueConstraintArtifact);
    expect(boolComponent.formattedDefaultValue).toBe('true');
    const boolYaml = boolComponent.toYaml();
    expect(boolYaml).toContain('version: "1.0"');
    expect(boolYaml).toContain('defaultValue: true');

    const iriComponent = details({
      '@id': sampleId,
      'schema:name': 'Cell types',
      'pav:version': '0.0.1',
      _valueConstraints: {
        datatype: 'iri',
        multipleChoice: true,
        defaultValue: {'@id': 'http://purl.obolibrary.org/obo/CL_0000066', 'rdfs:label': 'epithelial cell'},
      },
    } as unknown as ValueConstraintArtifact);
    expect(iriComponent.formattedDefaultValue).toBe('epithelial cell (http://purl.obolibrary.org/obo/CL_0000066)');
    const iriYaml = iriComponent.toYaml();
    expect(iriYaml).toContain('multipleChoice: true');
    expect(iriYaml).toContain('defaultValue: {"@id":"http://purl.obolibrary.org/obo/CL_0000066","rdfs:label":"epithelial cell"}');
  });

  describe('rendered', () => {
    const render = async (doc: ValueConstraintArtifact, preview = false) => {
      await TestBed.configureTestingModule({
        imports: [CommonModule, RouterLink, TranslatePipe, MaterialModule, CedarIconDirective],
        declarations: [ValueConstraintDetailsComponent, ValueConstraintExpansionComponent],
        schemas: [CUSTOM_ELEMENTS_SCHEMA],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          provideTranslateService({loader: provideTranslateLoader(BundledTranslateLoader)}),
        ],
      }).compileComponents();
      TestBed.inject(TranslateService).use('en');
      const fixture = TestBed.createComponent(ValueConstraintDetailsComponent);
      fixture.componentRef.setInput('valueConstraint', doc);
      fixture.componentRef.setInput('preview', preview);
      fixture.detectChanges();
      return {fixture, host: fixture.nativeElement as HTMLElement, backend: TestBed.inject(HttpTestingController)};
    };

    it('renders composed rules and a closed expansion preview that requests nothing', async () => {
      const {host, backend} = await render(composedDoc());
      const text = host.textContent?.replace(/\s+/g, ' ') ?? '';
      expect(host.querySelector('.vc-include-inactive')?.textContent).toContain('Includes inactive (obsolete) terms.');
      expect(text).toContain('Leaf descendant: only descendants without children · CL · Max depth: 3');
      expect(text).toContain('Reference');
      expect(text).toContain('Version: 1.2.0');
      expect(host.querySelector('a.vc-ref-link')).not.toBeNull();
      expect(text).toContain('Terms in all of:');
      expect(host.querySelectorAll('.vc-operands li').length).toBe(4);
      expect(host.querySelector('.vc-subsection-title')?.textContent).toContain('Excluded terms');
      expect(host.querySelectorAll('.vc-exclude tbody > tr').length).toBe(5);
      expect(host.querySelector('.vc-exclude')?.textContent).toContain('CD4 T cell');

      const preview = host.querySelector('app-value-constraint-expansion');
      expect(preview).not.toBeNull();
      expect(preview!.querySelector('.vc-expansion-toggle')?.getAttribute('aria-expanded')).toBe('false');
      backend.expectNone(() => true);
      backend.verify();
    });

    it('does not show the expansion preview for a non-IRI value constraint', async () => {
      const {host, backend} = await render({
        '@id': sampleId,
        '@type': 'https://schema.metadatacenter.org/core/ValueConstraint',
        'schema:name': 'Specimen code',
        _valueConstraints: {datatype: 'xsd:string', minLength: 2},
      } as unknown as ValueConstraintArtifact);
      expect(host.querySelector('.vc-meta-grid')).not.toBeNull();
      expect(host.querySelector('app-value-constraint-expansion')).toBeNull();
      expect(host.textContent).not.toContain('Preview expanded terms');
      backend.verify();
    });

    it('gives its dates as a reader writes them, and keeps the stored value on them', async () => {
      const stored = '2026-11-05T14:12:09-08:00';
      const {host} = await render({
        '@id': sampleId, 'schema:name': 'Specimen code', 'pav:createdOn': stored, 'pav:lastUpdatedOn': 'last spring',
        _valueConstraints: {datatype: 'xsd:string'},
      } as unknown as ValueConstraintArtifact);
      const [created, updated] = host.querySelectorAll('time');
      expect(created.textContent).toMatch(/^[56] Nov 2026, \d\d:\d\d$/);
      expect(created.dateTime).toBe(stored);
      expect(created.title).toBe(stored);
      expect(updated.textContent).toBe('last spring');
    });

    it('offers no download in a folder\'s preview', async () => {
      const {host} = await render(composedDoc(), true);
      expect(host.querySelector('.vc-download-trigger')).toBeNull();
      expect(host.querySelector('.vc-table')).not.toBeNull();
    });

    it('omits the Exclusions column when no row carries legacy per-source exclusions', async () => {
      const {host} = await render({
        '@id': sampleId,
        'schema:name': 'Plain term',
        _valueConstraints: {
          datatype: 'iri',
          values: [{type: 'class', sourceSystem: 'bioportal', sourceAcronym: 'CL', termIri: 'http://purl.obolibrary.org/obo/CL_0000084', termLabel: 'T cell'}],
        },
      } as unknown as ValueConstraintArtifact);
      const headers = Array.from(host.querySelectorAll('.vc-table thead th')).map((th) => th.textContent?.trim());
      expect(headers).toEqual(['Type', 'Source', 'IRI', 'Scope']);
      expect(host.textContent).toContain('CL · BioPortal');
    });
  });
});
