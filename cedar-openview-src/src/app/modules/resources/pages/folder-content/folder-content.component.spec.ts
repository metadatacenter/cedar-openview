import {TestBed} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap, Router} from '@angular/router';
import {provideTranslateService} from '@ngx-translate/core';
import {BehaviorSubject} from 'rxjs';
import {vi} from 'vitest';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {DataStoreService} from '../../../../services/data-store.service';
import {RestApiUrlService} from '../../../../services/rest-api-url.service';
import {FolderContent} from '../../../../shared/model/folder-content.model';
import {FolderContentComponent} from './folder-content.component';

describe('FolderContentComponent', () => {
  const entries = (count: number) =>
    Array.from({length: count}, (_, i) => ({'@id': `urn:${i}`, resourceType: 'field' as const, 'schema:name': `Field ${i}`}));

  /** The page at `offset` of a folder, with a way to move the address on. */
  const open = (content: Partial<FolderContent>, address: {folderId: string; offset?: string} = {folderId: 'a'}) => {
    const maps = ({folderId, offset}: {folderId: string; offset?: string}) => ({
      paramMap: convertToParamMap({folderId}), queryParamMap: convertToParamMap(offset ? {offset} : {}),
    });
    const paramMap = new BehaviorSubject(maps(address).paramMap);
    const queryParamMap = new BehaviorSubject(maps(address).queryParamMap);
    const route = {paramMap, queryParamMap, snapshot: maps(address)};
    const store = {getFolderContent: () => Object.assign(new FolderContent(), content)} as unknown as DataStoreService;
    const dataHandler = {
      reset: vi.fn().mockReturnThis(), requireId: vi.fn().mockReturnThis(), load: vi.fn((loaded: () => void) => loaded()),
    };
    TestBed.resetTestingModule().configureTestingModule({providers: [provideTranslateService()]});
    const component = TestBed.runInInjectionContext(() => new FolderContentComponent(
      {} as Router, route as unknown as ActivatedRoute, store, dataHandler as unknown as DataHandlerService));
    component.ngOnInit();
    const goTo = (next: {folderId: string; offset?: string}) => {
      // The router replaces the snapshot, then announces the query and the path one after the other.
      route.snapshot = maps(next);
      queryParamMap.next(route.snapshot.queryParamMap);
      paramMap.next(route.snapshot.paramMap);
    };
    return {component, dataHandler, goTo};
  };

  it('asks for as much of a folder as the server gives at once, folders first', () => {
    const urls = new RestApiUrlService();
    urls.API_URL = 'https://open.metadatacenter.org/';
    expect(urls.folderContent('a')).toBe('https://open.metadatacenter.org/folders/a?sort=foldersFirst%2Cname&limit=500');
    expect(urls.folderContent('a', 500)).toMatch(/&offset=500$/);
  });

  it('shows the folder\'s own name and description, and its public ancestors', () => {
    const {component} = open({
      folder: {'@id': 'urn:c', 'schema:name': 'Lung', 'schema:description': ' Cells '},
      pathInfo: [{'@id': 'urn:b', 'schema:name': 'Public'}, {'@id': 'urn:c', 'schema:name': 'Lung'}],
    });
    expect(component.name).toBe('Lung');
    expect(component.description).toBe('Cells');
    expect(component.ancestors).toEqual([{'@id': 'urn:b', 'schema:name': 'Public'}]);
  });

  it('takes the name from the path where a server states no folder', () => {
    const {component} = open({pathInfo: [{'schema:name': '/'}, {'schema:name': 'Lung'}]});
    expect(component.name).toBe('Lung');
    expect(component.description).toBe('');
  });

  it('pages only a folder that holds more than one page does', () => {
    const {component} = open({resources: entries(500), totalCount: 500});
    expect([component.paged, component.previousPage, component.nextPage]).toEqual([false, null, null]);
  });

  it('leads from page to page, and leaves the first page\'s address bare', () => {
    expect(open({resources: entries(500), totalCount: 1100}).component.nextPage).toEqual({offset: 500});
    const middle = open({resources: entries(500), totalCount: 1100}, {folderId: 'a', offset: '500'}).component;
    expect(middle.previousPage).toEqual({offset: null});
    expect(middle.nextPage).toEqual({offset: 1000});
    const last = open({resources: entries(100), totalCount: 1100}, {folderId: 'a', offset: '1000'}).component;
    expect(last.previousPage).toEqual({offset: 500});
    expect(last.nextPage).toBeNull();
  });

  it('leads back to the last page from an address past the end', () => {
    const {component} = open({resources: [], totalCount: 1100}, {folderId: 'a', offset: '9000'});
    expect(component.paged).toBe(true);
    expect(component.previousPage).toEqual({offset: 1000});
    expect(component.nextPage).toBeNull();
  });

  it.each(['-5', 'abc', ''])('reads the offset "%s" as the first page', (offset) => {
    expect(open({}, {folderId: 'a', offset}).component.offset).toBe(0);
  });

  it('reads a folder once when both its page and the folder change', () => {
    const {component, dataHandler, goTo} = open({}, {folderId: 'a', offset: '500'});
    goTo({folderId: 'b'});
    expect(component.folderId).toBe('b');
    expect(component.offset).toBe(0);
    expect(dataHandler.load).toHaveBeenCalledTimes(2);
  });

  it('clamps negative totalCount and falls back for unnamed resources', () => {
    const {component} = open({resources: [], totalCount: -1});
    expect(component.safeTotalCount).toBe(0);
    expect(component.resourceLabel({'@id': 'urn:1', resourceType: 'field', 'schema:name': null as unknown as string})).toBe('Untitled');
  });
});
