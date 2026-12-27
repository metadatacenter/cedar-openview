import {HttpClient} from '@angular/common/http';
import {ElementRef} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {of} from 'rxjs';
import {vi} from 'vitest';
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
});
