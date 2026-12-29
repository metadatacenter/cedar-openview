import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {ActivatedRoute, convertToParamMap, Router} from '@angular/router';
import {provideTranslateLoader, provideTranslateService, TranslateService} from '@ngx-translate/core';
import {BehaviorSubject} from 'rxjs';
import {vi} from 'vitest';
import {globalAppConfig} from '../../../../../environments/global-app-config';
import {BundledTranslateLoader} from '../../../../i18n/bundled-translate-loader';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {DataStoreService} from '../../../../services/data-store.service';
import {ValueConstraintArtifact} from '../../../../shared/model/value-constraint.model';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {ValueConstraintComponent} from './value-constraint.component';

describe('ValueConstraintComponent', () => {
  const sampleId = 'https://repo.metadatacenter.org/value-constraints/10000000-0000-4000-8000-000000000001';

  const makeComponent = (doc?: ValueConstraintArtifact, loadError?: {status: number}) => {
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
    globalAppConfig.designerUrl = 'https://designer.metadatacenter.org/';
    const route = {
      paramMap: new BehaviorSubject(convertToParamMap({valueConstraintId: sampleId})).asObservable(),
    } as unknown as ActivatedRoute;
    TestBed.configureTestingModule({
      providers: [provideTranslateService({loader: provideTranslateLoader(BundledTranslateLoader)})],
    });
    TestBed.inject(TranslateService).use('en');
    const component = TestBed.runInInjectionContext(
      () => new ValueConstraintComponent({} as Router, route, store, dataHandler as unknown as DataHandlerService),
    );
    component.ngOnInit();
    return {component, dataHandler};
  };

  it('loads the value constraint the address names, titles the page by it and links to the Designer', () => {
    const doc = {'@id': sampleId, 'schema:name': 'Specimen code'} as unknown as ValueConstraintArtifact;
    const {component, dataHandler} = makeComponent(doc);
    expect(dataHandler.requireId).toHaveBeenCalledWith(DataHandlerDataId.VALUE_CONSTRAINT, sampleId);
    expect(component.valueConstraint).toBe(doc);
    expect(component.cedarLink).toMatch(/^https:\/\/designer\.metadatacenter\.org\/value-constraints\/edit\//);
    expect(TestBed.inject(Title).getTitle()).toBe('Specimen code – CEDAR OpenView');
  });

  it('records why a load failed, and reads again when asked to', () => {
    const {component, dataHandler} = makeComponent(undefined, {status: 401});
    expect(component.artifactStatus).toBe(401);
    expect(component.valueConstraint).toBeUndefined();
    dataHandler.load.mockImplementation(() => undefined);
    component.load();
    expect(component.artifactStatus).toBeNull();
    expect(dataHandler.load).toHaveBeenCalledTimes(2);
  });
});
