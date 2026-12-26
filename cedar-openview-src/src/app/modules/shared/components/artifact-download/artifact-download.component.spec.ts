import {TestBed} from '@angular/core/testing';
import {afterEach, beforeEach, vi} from 'vitest';
import {ArtifactDownloadComponent} from './artifact-download.component';

describe('ArtifactDownloadComponent', () => {
  const saved: {name: string; content: Blob}[] = [];

  beforeEach(() => {
    saved.length = 0;
    let content: Blob;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      content = blob as Blob;
      return 'blob:saved';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push({name: this.download, content});
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const make = (artifact: object) => {
    TestBed.configureTestingModule({declarations: [ArtifactDownloadComponent]}).overrideComponent(
      ArtifactDownloadComponent, {set: {template: '', styles: [], styleUrls: []}});
    const component = TestBed.createComponent(ArtifactDownloadComponent).componentInstance;
    component.artifact = artifact as never;
    component.kind = 'element';
    return component;
  };

  it('saves the stored JSON indented, under the artifact\'s own name', async () => {
    make({'schema:name': ' Preparation / Änderung '}).downloadJson();
    expect(saved[0].name).toBe('Preparation-Änderung-element.json');
    expect(await saved[0].content.text()).toBe('{\n  "schema:name": " Preparation / Änderung "\n}');
  });

  it('says so when the library cannot read the artifact, saves nothing, and clears the message on the next try', async () => {
    const component = make({'schema:name': '///'});
    await component.downloadYaml();
    expect(component.failed).toBe(true);
    expect(saved).toEqual([]);
    component.downloadJson();
    expect(component.failed).toBe(false);
    expect(saved[0].name).toBe('cedar-element.json');
  });
});
