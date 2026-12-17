import {TestBed} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap, Router} from '@angular/router';
import {BehaviorSubject} from 'rxjs';
import {vi} from 'vitest';
import {globalAppConfig} from '../../../../../environments/global-app-config';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {DataStoreService} from '../../../../services/data-store.service';
import {RestApiUrlService} from '../../../../services/rest-api-url.service';
import {ValueConstraintArtifact} from '../../../../shared/model/value-constraint.model';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {FolderContentComponent} from '../folder-content/folder-content.component';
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
});
