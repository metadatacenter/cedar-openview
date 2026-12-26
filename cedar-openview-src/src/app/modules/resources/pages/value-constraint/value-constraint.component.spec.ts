import {CommonModule} from '@angular/common';
import {CUSTOM_ELEMENTS_SCHEMA} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ActivatedRoute, convertToParamMap, Router} from '@angular/router';
import {provideTranslateLoader, provideTranslateService, TranslatePipe, TranslateService} from '@ngx-translate/core';
import {BehaviorSubject} from 'rxjs';
import {vi} from 'vitest';
import {globalAppConfig} from '../../../../../environments/global-app-config';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {DataStoreService} from '../../../../services/data-store.service';
import {RestApiUrlService} from '../../../../services/rest-api-url.service';
import {ValueConstraintArtifact} from '../../../../shared/model/value-constraint.model';
import {BundledTranslateLoader} from '../../../../i18n/bundled-translate-loader';
import {MaterialModule} from '../../../material-module';
import {CedarIconDirective} from '../../../shared/directives/cedar-icon.directive';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {FolderContentComponent} from '../folder-content/folder-content.component';
import {ValueConstraintExpansionComponent} from './value-constraint-expansion.component';
import {ValueConstraintComponent} from './value-constraint.component';

describe('ValueConstraintComponent', () => {
  const sampleId = 'https://repo.metadatacenter.org/value-constraints/10000000-0000-4000-8000-000000000001';

  const makeComponent = (doc?: ValueConstraintArtifact, loadError?: {status: number}) => {
    const paramMap$ = new BehaviorSubject(convertToParamMap({valueConstraintId: sampleId}));
    const store = new DataStoreService();
    if (doc) store.setValueConstraint(sampleId, doc);
    const dataHandler = {
      reset: vi.fn().mockReturnThis(),
      requireId: vi.fn().mockReturnThis(),
      load: vi.fn((onOk?: () => void, onErr?: (err: unknown, st: unknown) => void) => {
        if (loadError) onErr?.(loadError, {});
        else onOk?.();
      }),
    };
    globalAppConfig.apiUrl = 'https://open.metadatacenter.org/';
    globalAppConfig.cedarUrl = 'https://cedar.metadatacenter.org/';
    globalAppConfig.designerUrl = 'https://designer.metadatacenter.org/';
    const restApiUrl = new RestApiUrlService();
    restApiUrl.API_URL = globalAppConfig.apiUrl;

    const router = {navigateByUrl: vi.fn()} as unknown as Router;
    const route = {paramMap: paramMap$.asObservable()} as unknown as ActivatedRoute;
    const component = TestBed.runInInjectionContext(
      () =>
        new ValueConstraintComponent(
          router,
          route,
          store,
          dataHandler as unknown as DataHandlerService,
          restApiUrl,
        ),
    );
    return {component, dataHandler, router};
  };

  it('states caDSR as the source of a CDE\'s answers and no source for another list\'s own answer', () => {
    const cadsr = 'https://repo.metadatacenter.org/cadsr/value-domains/2015151/codes/Alive';
    const other = 'https://example.org/values/other';
    const answer = {type: 'class', sourceAcronym: 'LOCAL', termType: 'value'};
    const scopes = (rules: object) => {
      const {component} = makeComponent({'@id': sampleId, _valueConstraints: {datatype: 'iri', ...rules}} as unknown as ValueConstraintArtifact);
      component.ngOnInit();
      return component.controlledTermRows.map((row) => row.scope);
    };
    expect(scopes({values: [
      {...answer, termIri: cadsr, termLabel: 'ALIVE'},
      {...answer, sourceSystem: 'bioportal', termIri: other, termLabel: 'Other'},
      {...answer, sourceSystem: 'agroportal', termIri: other, termLabel: 'Other'},
    ]})).toEqual(['caDSR', '', 'LOCAL · agroportal']);
    expect(scopes({classes: [
      {uri: cadsr, source: 'LOCAL', prefLabel: 'ALIVE'},
      {uri: other, source: 'LOCAL', prefLabel: 'Other'},
    ]})).toEqual(['caDSR', '']);
  });

  it('loads a text value constraint, builds links, summarizes rules, and serializes YAML', async () => {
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

    const {component, dataHandler} = makeComponent(doc);
    component.ngOnInit();

    expect(dataHandler.requireId).toHaveBeenCalledWith(DataHandlerDataId.VALUE_CONSTRAINT, sampleId);
    expect(component.valueConstraint).toBe(doc);
    expect(component.datatype).toBe('xsd:string');
    expect(component.datatypeLabelKey).toBe('ValueConstraint.Datatypes.Text');
    expect(component.cedarLink).toContain('https://designer.metadatacenter.org/value-constraints/edit/');
    expect(component.downloadJsonUrl).toContain('/value-constraints/');
    expect(component.downloadJsonUrl).toContain('/download');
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

    const {component} = makeComponent(doc);
    component.ngOnInit();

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
        scope: 'CL · maxDepth: 2',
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

    const temporal = makeComponent(temporalDoc).component;
    temporal.ngOnInit();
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

    const numeric = makeComponent(numericDoc).component;
    numeric.ngOnInit();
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

    const duration = makeComponent(durationDoc).component;
    duration.ngOnInit();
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

    const coded = makeComponent(codedDoc).component;
    coded.ngOnInit();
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
        scope: 'CL · maxDepth: 2',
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
    const codedYaml = coded.toYaml()!;
    expect(codedYaml).toContain('sourceAcronym: "CL"');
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
      const {component} = makeComponent(doc);
      component.ngOnInit();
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

  it('records HTTP error status when the value constraint is closed or missing', () => {
    const {component} = makeComponent(undefined, {status: 401});
    component.ngOnInit();
    expect(component.artifactStatus).toBe(401);
    expect(component.valueConstraint).toBeUndefined();
  });

  it('links value-constraint rows in open folders to /value-constraints/:id without enabling CEE preview', () => {
    const navigateByUrl = vi.fn((_url: string, _extras?: unknown) => Promise.resolve(true));
    const router = {navigateByUrl} as unknown as Router;
    const route = {paramMap: new BehaviorSubject(convertToParamMap({})).asObservable()} as unknown as ActivatedRoute;
    const store = new DataStoreService();
    const dataHandler = {reset: vi.fn().mockReturnThis()} as unknown as DataHandlerService;
    const folder = TestBed.runInInjectionContext(
      () => new FolderContentComponent(router, route, store, dataHandler),
    );
    const resource = {
      '@id': sampleId,
      resourceType: 'value-constraint' as const,
      'schema:name': 'Specimen code',
    };
    expect(folder.openable(resource)).toBe(true);
    expect(folder.previewable(resource)).toBe(false);
    folder.open(resource);
    expect(navigateByUrl.mock.calls[0]?.[0]).toMatch(/^\/value-constraints\//);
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
    const {component} = makeComponent(composedDoc());
    component.ngOnInit();

    expect(component.rules.includeInactive).toBe(true);
    expect(component.controlledTermRows).toEqual([
      {
        kind: 'branch',
        label: 'epithelial cell',
        iri: 'http://purl.obolibrary.org/obo/CL_0000066',
        scope: 'CL · maxDepth: 3',
        exclusions: [],
        operatorKey: 'ValueConstraint.BranchOperators.descendantLeaf',
      },
      {
        kind: 'reference',
        label: 'https://repo.metadatacenter.org/value-constraints/20000000-0000-4000-8000-000000000002',
        iri: 'https://repo.metadatacenter.org/value-constraints/20000000-0000-4000-8000-000000000002',
        scope: 'version: 1.2.0',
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
    expect(excluded[3]).toMatchObject({scope: 'version: 2.0.0'});
    expect(excluded[4].operands?.map((operand) => operand.kind)).toEqual(['class', 'reference']);

    const yaml = component.toYaml()!;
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
      '        sourceAcronym: "CL"\n',
    );
    expect(yaml).toContain('        exclusions:\n          - "http://purl.obolibrary.org/obo/CL_0000625"\n');
    expect(yaml).toContain('exclude:\n  - type: class\n');
    expect(yaml).toContain('    operator: descendant-of\n');
  });

  it('offers the expansion preview only for a controlled-term constraint that loaded cleanly', () => {
    const coded = makeComponent(composedDoc()).component;
    coded.ngOnInit();
    expect(coded.showExpansionPreview).toBe(true);

    const text = makeComponent({
      '@id': sampleId,
      'schema:name': 'Specimen code',
      _valueConstraints: {datatype: 'xsd:string'},
    } as unknown as ValueConstraintArtifact).component;
    text.ngOnInit();
    expect(text.showExpansionPreview).toBe(false);

    const failed = makeComponent(undefined, {status: 404}).component;
    failed.ngOnInit();
    expect(failed.showExpansionPreview).toBe(false);
  });

  describe('rendered', () => {
    const render = async (doc: ValueConstraintArtifact) => {
      const store = new DataStoreService();
      store.setValueConstraint(sampleId, doc);
      const dataHandler = {
        reset: vi.fn().mockReturnThis(),
        requireId: vi.fn().mockReturnThis(),
        load: vi.fn((onOk?: () => void) => onOk?.()),
      };
      globalAppConfig.apiUrl = 'https://open.metadatacenter.org/';
      await TestBed.configureTestingModule({
        imports: [CommonModule, TranslatePipe, MaterialModule, CedarIconDirective],
        declarations: [ValueConstraintComponent, ValueConstraintExpansionComponent],
        schemas: [CUSTOM_ELEMENTS_SCHEMA],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideTranslateService({loader: provideTranslateLoader(BundledTranslateLoader)}),
          {provide: Router, useValue: {navigateByUrl: vi.fn()}},
          {provide: ActivatedRoute, useValue: {paramMap: new BehaviorSubject(convertToParamMap({valueConstraintId: sampleId}))}},
          {provide: DataStoreService, useValue: store},
          {provide: DataHandlerService, useValue: dataHandler},
        ],
      }).compileComponents();
      TestBed.inject(RestApiUrlService).API_URL = globalAppConfig.apiUrl;
      TestBed.inject(TranslateService).use('en');
      const fixture = TestBed.createComponent(ValueConstraintComponent);
      fixture.detectChanges();
      return {fixture, host: fixture.nativeElement as HTMLElement, backend: TestBed.inject(HttpTestingController)};
    };

    it('renders composed rules and a closed expansion preview that requests nothing', async () => {
      const {host, backend} = await render(composedDoc());
      const text = host.textContent?.replace(/\s+/g, ' ') ?? '';
      expect(host.querySelector('.vc-include-inactive')?.textContent).toContain('Includes inactive (obsolete) terms.');
      expect(text).toContain('Leaf descendant: only descendants without children · CL · maxDepth: 3');
      expect(text).toContain('Reference');
      expect(text).toContain('version: 1.2.0');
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
  });
});
