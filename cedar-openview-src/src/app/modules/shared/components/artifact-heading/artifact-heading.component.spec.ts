import {TestBed} from '@angular/core/testing';
import {provideTranslateLoader, provideTranslateService, TranslatePipe, TranslateService} from '@ngx-translate/core';
import {BundledTranslateLoader} from '../../../../i18n/bundled-translate-loader';
import {ArtifactHeadingComponent} from './artifact-heading.component';

describe('ArtifactHeadingComponent', () => {
  const show = (inputs: Record<string, unknown>, language = 'en') => {
    TestBed.configureTestingModule({
      imports: [TranslatePipe],
      declarations: [ArtifactHeadingComponent],
      providers: [provideTranslateService({loader: provideTranslateLoader(BundledTranslateLoader)})],
    });
    TestBed.inject(TranslateService).use(language);
    const fixture = TestBed.createComponent(ArtifactHeadingComponent);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const all = (selector: string) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll(selector)].map((node) => node.textContent);
    return {
      title: all('h1'), template: all('.artifact-template'), description: all('.artifact-description'),
      provenance: all('.artifact-provenance span'),
    };
  };
  const element = {'schema:name': 'Address', 'skos:prefLabel': 'Postal address', 'schema:description': ' Where it is ', 'pav:version': '1.2.0', 'bibo:status': 'bibo:published'};

  it('titles an artifact by its label, with its version, status and description', () => {
    expect(show({artifact: element, kind: 'element', describe: true})).toEqual({
      title: ['Postal address'], template: [], description: ['Where it is'], provenance: ['Element version 1.2.0', 'Published'],
    });
  });

  it('gives a description only where the page shows it nowhere else', () => {
    expect(show({artifact: element, kind: 'field'}).description).toEqual([]);
  });

  it('titles metadata by its own name, and gives the name, version and status of its template', () => {
    const artifact = {'schema:name': 'Mouse 12', 'schema:description': 'Left lung'};
    const template = {'schema:name': 'Sample', 'pav:version': '2.0.0', 'bibo:status': 'bibo:draft'};
    expect(show({artifact, template, kind: 'instance', describe: true})).toEqual({
      title: ['Mouse 12'], template: ['Template: Sample'], description: ['Left lung'], provenance: ['Template version 2.0.0', 'Draft'],
    });
  });

  it('names the kind of an artifact that has no name or version', () => {
    const shown = show({artifact: {}, kind: 'element'}, 'hu');
    expect(shown.title).toEqual(['Elem']);
    expect(shown.provenance).toEqual(['Elem']);
  });
});
