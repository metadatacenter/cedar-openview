import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {ElementRef} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {of, throwError} from 'rxjs';
import {vi} from 'vitest';
import {provideTranslateLoader, provideTranslateService, TranslatePipe, TranslateService} from '@ngx-translate/core';
import {BundledTranslateLoader} from '../../../../i18n/bundled-translate-loader';
import {MaterialModule} from '../../../material-module';
import {CedarIconDirective} from '../../../shared/directives/cedar-icon.directive';
import {CeeConfigService} from '../../../../services/cee-config.service';
import {CeeLoader} from '../../../../services/cee-loader.service';
import {RestApiUrlService} from '../../../../services/rest-api-url.service';
import {ArtifactPreviewComponent} from './artifact-preview.component';

describe('OpenView bound-field preview', () => {
  it('keeps a repeated field’s pin and local default across preview and try-out without fetching the definition', async () => {
    const field = {
      'schema:schemaVersion': '1.7.0',
      'schema:name': 'Specimen ID at receipt',
      'schema:description': 'Transcribe the identifier seen by the receiving laboratory.',
      _valueConstraintRef: {
        id: 'https://repo.metadatacenter.org/value-constraints/10000000-0000-4000-8000-000000000001',
        version: '1.2.2',
      },
      _valueConstraints: {requiredValue: false, minLength: 6, maxLength: 16, regex: '^SP-[A-Z0-9]+$', defaultValue: 'SP-A12'},
    };
    const element = {
      '@id': 'urn:receipt',
      '@type': 'https://schema.metadatacenter.org/core/TemplateElement',
      'schema:schemaVersion': '1.7.0',
      properties: {Specimen: {type: 'array', items: field}},
    };
    const stored = structuredClone(element);
    const get = vi.fn(() => of(stored));
    TestBed.configureTestingModule({providers: [
      {provide: CeeLoader, useValue: {load: async () => {}}},
      {provide: CeeConfigService, useValue: {value: {}}},
      {provide: HttpClient, useValue: {get}},
      {provide: RestApiUrlService, useValue: {templateElement: () => '/element'}},
    ]});
    const preview = TestBed.runInInjectionContext(() => new ArtifactPreviewComponent());
    preview.resource = {'@id': element['@id'], 'schema:name': 'Receipt', resourceType: 'element'};
    preview.dialog = new ElementRef(document.body.appendChild(document.createElement('dialog')));
    preview.mount = new ElementRef(preview.dialog.nativeElement.appendChild(document.createElement('div')));
    // Observe the public inputs at the custom-element boundary without loading another application.
    const registered = vi.spyOn(customElements, 'get').mockReturnValue(HTMLElement);
    const viewer = () => preview.mount.nativeElement.querySelector('cedar-embeddable-editor')!;
    try {
      await preview.ngAfterViewInit();
      const template = {...element, '@id': 'urn:cedar:openview:element', '@type': 'https://schema.metadatacenter.org/core/Template'};
      expect(viewer().templateObject).toEqual(template);
      viewer().eventHandler!.ready!();
      viewer().templateObject['properties'] = {};
      preview.toggleTryOut();
      expect(viewer().templateObject).toEqual(template);
      expect(stored).toEqual(element);
      expect(get).toHaveBeenCalledExactlyOnceWith('/element');
    } finally {
      registered.mockRestore();
      preview.ngOnDestroy();
      preview.dialog.nativeElement.remove();
    }
  });

  it('shows a value constraint without asking for the editor', async () => {
    const stored = {'@id': 'urn:constraint', 'schema:name': 'Cell types', _valueConstraints: {datatype: 'iri'}};
    const load = vi.fn();
    TestBed.configureTestingModule({providers: [
      {provide: CeeLoader, useValue: {load}},
      {provide: CeeConfigService, useValue: {value: {}}},
      {provide: HttpClient, useValue: {get: () => of(stored)}},
      {provide: RestApiUrlService, useValue: {valueConstraint: () => '/constraint'}},
    ]});
    const preview = TestBed.runInInjectionContext(() => new ArtifactPreviewComponent());
    preview.resource = {'@id': stored['@id'], 'schema:name': 'Cell types', resourceType: 'value-constraint'};
    preview.dialog = new ElementRef(document.body.appendChild(document.createElement('dialog')));
    preview.mount = new ElementRef(preview.dialog.nativeElement.appendChild(document.createElement('div')));
    try {
      await preview.ngAfterViewInit();
      expect(preview.valueConstraint()).toEqual(stored);
      expect(preview.loading()).toBe(false);
      expect(load).not.toHaveBeenCalled();
      expect(preview.mount.nativeElement.childElementCount).toBe(0);
    } finally {
      preview.ngOnDestroy();
      preview.dialog.nativeElement.remove();
    }
  });

  it('renders a value-constraint preview header icon while loading without throwing', async () => {
    const get = vi.fn(() => throwError(() => new HttpErrorResponse({status: 500})));
    await TestBed.configureTestingModule({
      imports: [MaterialModule, TranslatePipe, CedarIconDirective],
      declarations: [ArtifactPreviewComponent],
      providers: [
        provideTranslateService({loader: provideTranslateLoader(BundledTranslateLoader)}),
        {provide: CeeLoader, useValue: {load: async () => {}}},
        {provide: CeeConfigService, useValue: {value: {}}},
        {provide: HttpClient, useValue: {get}},
        {provide: RestApiUrlService, useValue: {valueConstraint: () => '/constraint'}},
      ],
    }).compileComponents();
    TestBed.inject(TranslateService).use('en');
    const fixture = TestBed.createComponent(ArtifactPreviewComponent);
    fixture.componentRef.setInput('resource', {'@id': 'urn:vc', 'schema:name': 'Broken VC', resourceType: 'value-constraint'});
    expect(() => fixture.detectChanges()).not.toThrow();
    fixture.destroy();
  });

  it('reports Preview.TemplateClosed when an instance template returns 403', async () => {
    const instance = {'@id': 'urn:i', 'schema:isBasedOn': 'urn:t'};
    const get = vi.fn((url: string) =>
      url === '/instance' ? of(instance) : throwError(() => new HttpErrorResponse({status: 403})),
    );
    TestBed.configureTestingModule({providers: [
      {provide: CeeLoader, useValue: {load: async () => {}}},
      {provide: CeeConfigService, useValue: {value: {}}},
      {provide: HttpClient, useValue: {get}},
      {provide: RestApiUrlService, useValue: {templateInstance: () => '/instance', template: () => '/template'}},
    ]});
    const preview = TestBed.runInInjectionContext(() => new ArtifactPreviewComponent());
    preview.resource = {'@id': 'urn:i', 'schema:name': 'Meta', resourceType: 'instance'};
    preview.dialog = new ElementRef(document.body.appendChild(document.createElement('dialog')));
    preview.mount = new ElementRef(preview.dialog.nativeElement.appendChild(document.createElement('div')));
    try {
      await preview.ngAfterViewInit();
      expect(preview.error()).toBe('Preview.TemplateClosed');
    } finally {
      preview.ngOnDestroy();
      preview.dialog.nativeElement.remove();
    }
  });

  it('hides the template description when previewing an instance and falls back for unnamed resources', async () => {
    const instance = {'@id': 'urn:i', 'schema:isBasedOn': 'urn:t'};
    const template = {'@id': 'urn:t', 'schema:description': 'Template desc'};
    const get = vi.fn((url: string) => of(url === '/instance' ? instance : template));
    TestBed.configureTestingModule({providers: [
      {provide: CeeLoader, useValue: {load: async () => {}}},
      {provide: CeeConfigService, useValue: {value: {}}},
      {provide: HttpClient, useValue: {get}},
      {provide: RestApiUrlService, useValue: {templateInstance: () => '/instance', template: () => '/template'}},
    ]});
    const preview = TestBed.runInInjectionContext(() => new ArtifactPreviewComponent());
    preview.resource = {'@id': 'urn:i', 'schema:name': null, resourceType: 'instance'};
    preview.dialog = new ElementRef(document.body.appendChild(document.createElement('dialog')));
    preview.mount = new ElementRef(preview.dialog.nativeElement.appendChild(document.createElement('div')));
    const registered = vi.spyOn(customElements, 'get').mockReturnValue(HTMLElement);
    try {
      expect(preview.name).toBe('Untitled');
      await preview.ngAfterViewInit();
      const viewer = preview.mount.nativeElement.querySelector('cedar-embeddable-editor') as any;
      expect(viewer.config.showTemplateDescription).toBe(false);
    } finally {
      registered.mockRestore();
      preview.ngOnDestroy();
      preview.dialog.nativeElement.remove();
    }
  });
});
