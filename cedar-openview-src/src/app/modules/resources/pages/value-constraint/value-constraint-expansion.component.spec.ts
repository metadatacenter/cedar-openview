import {CommonModule} from '@angular/common';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting, TestRequest} from '@angular/common/http/testing';
import {provideTranslateLoader, provideTranslateService, TranslatePipe, TranslateService} from '@ngx-translate/core';
import {vi} from 'vitest';
import {globalAppConfig} from '../../../../../environments/global-app-config';
import {BundledTranslateLoader} from '../../../../i18n/bundled-translate-loader';
import {resourcePathId} from '../../../../resource-address';
import {RestApiUrlService} from '../../../../services/rest-api-url.service';
import {
  ExpandedTermMember,
  ValueConstraintExpansionResponse,
} from '../../../../shared/model/value-constraint.model';
import {MaterialModule} from '../../../material-module';
import {CedarIconDirective} from '../../../shared/directives/cedar-icon.directive';
import {
  csvField,
  expansionDownloadToJson,
  expansionMembersToCsv,
  ValueConstraintExpansionComponent,
} from './value-constraint-expansion.component';

const API = 'https://open.metadatacenter.org/';
const sampleId = 'https://repo.metadatacenter.org/value-constraints/10000000-0000-4000-8000-000000000001';
// The open API's address of the sample, encoded as the page's other requests encode it.
const expandPath = `${API}value-constraints/${encodeURIComponent(resourcePathId(sampleId))}/expand`;

const member = (n: number, extra: Partial<ExpandedTermMember> = {}): ExpandedTermMember => ({
  iri: `http://purl.obolibrary.org/obo/CL_${String(n).padStart(7, '0')}`,
  code: `CL:${String(n).padStart(7, '0')}`,
  display: `cell ${n}`,
  system: 'http://purl.obolibrary.org/obo/cl.owl',
  version: '2026-01',
  inactive: false,
  sourceAcronym: 'CL',
  ...extra,
});

const page = (overrides: Partial<ValueConstraintExpansionResponse> = {}): ValueConstraintExpansionResponse => ({
  status: 'complete',
  total: 2,
  totalCapped: false,
  offset: 0,
  limit: 50,
  members: [member(1), member(2)],
  diagnostics: [],
  ...overrides,
});

const pageOf = (offset: number, count: number, total: number, extra: Partial<ValueConstraintExpansionResponse> = {}) =>
  page({offset, limit: count, total, members: Array.from({length: count}, (_, i) => member(offset + i + 1)), ...extra});

describe('ValueConstraintExpansionComponent', () => {
  let fixture: ComponentFixture<ValueConstraintExpansionComponent>;
  let component: ValueConstraintExpansionComponent;
  let backend: HttpTestingController;
  let saveFile: ReturnType<typeof vi.fn>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => host().textContent?.replace(/\s+/g, ' ') ?? '';
  const query = <T extends Element = HTMLElement>(selector: string) => host().querySelector<T>(selector) as T | null;

  const create = (inputs: {includeInactive?: boolean; preview?: boolean} = {}) => {
    fixture = TestBed.createComponent(ValueConstraintExpansionComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('valueConstraintId', sampleId);
    fixture.componentRef.setInput('valueConstraintName', 'Epithelial cell types');
    fixture.componentRef.setInput('includeInactive', inputs.includeInactive ?? false);
    fixture.componentRef.setInput('preview', inputs.preview ?? false);
    saveFile = vi.fn();
    (component as unknown as {saveFile: typeof saveFile}).saveFile = saveFile;
    fixture.detectChanges();
  };

  const expectPage = (params: Record<string, string>): TestRequest => {
    const request = backend.expectOne((req) => req.url.split('?')[0] === expandPath);
    const url = new URL(request.request.urlWithParams);
    expect(request.request.method).toBe('GET');
    expect(Object.fromEntries(url.searchParams.entries())).toEqual({lang: 'en', ...params});
    return request;
  };

  const flush = (request: TestRequest, body: object) => {
    request.flush(body);
    fixture.detectChanges();
  };

  const open = (body: object = page()) => {
    query<HTMLButtonElement>('.vc-expansion-toggle')!.click();
    fixture.detectChanges();
    flush(expectPage({limit: '50', offset: '0'}), body);
  };

  /** Answers every download page request, in order, until the download settles. */
  const answerDownload = async (answer: (offset: number, limit: number) => object) => {
    const offsets: Array<{offset: number; limit: number}> = [];
    for (let i = 0; i < 100; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const pending = backend.match((req) => req.url.split('?')[0] === expandPath);
      if (pending.length === 0) {
        if (component.downloading === null) break;
        continue;
      }
      for (const request of pending) {
        const params = new URL(request.request.urlWithParams).searchParams;
        const offset = Number(params.get('offset'));
        const limit = Number(params.get('limit'));
        offsets.push({offset, limit});
        const body = answer(offset, limit);
        if (body instanceof Error) request.flush('{}', {status: 503, statusText: 'Unavailable'});
        else request.flush(body);
      }
    }
    fixture.detectChanges();
    return offsets;
  };

  beforeEach(async () => {
    globalAppConfig.apiUrl = API;
    await TestBed.configureTestingModule({
      imports: [CommonModule, TranslatePipe, MaterialModule, CedarIconDirective],
      declarations: [ValueConstraintExpansionComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateService({loader: provideTranslateLoader(BundledTranslateLoader)}),
      ],
    }).compileComponents();
    TestBed.inject(RestApiUrlService).API_URL = API;
    TestBed.inject(TranslateService).use('en');
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('builds the expand address with the encoded identifier, clamped page size and only the stated parameters', () => {
    const urls = new RestApiUrlService();
    urls.API_URL = API;
    expect(urls.valueConstraintExpand(sampleId)).toBe(expandPath);
    const full = new URL(urls.valueConstraintExpand(sampleId, {
      filter: '  epithelial cell ',
      limit: 50,
      offset: 100,
      activeOnly: true,
      lang: 'en',
    }));
    expect(full.origin + full.pathname).toBe(expandPath);
    expect(Object.fromEntries(full.searchParams.entries())).toEqual({
      filter: 'epithelial cell',
      limit: '50',
      offset: '100',
      activeOnly: 'true',
      lang: 'en',
    });
    const clamped = new URL(urls.valueConstraintExpand(sampleId, {limit: 5000, offset: -3, filter: '   '}));
    expect(Object.fromEntries(clamped.searchParams.entries())).toEqual({limit: '200', offset: '0'});
    expect(new URL(urls.valueConstraintExpand(sampleId, {limit: 0})).searchParams.get('limit')).toBe('1');
  });

  it('stays closed and requests nothing until the preview is opened', () => {
    create();
    const toggle = query<HTMLButtonElement>('.vc-expansion-toggle')!;
    expect(toggle.textContent).toContain('Preview expanded terms');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(query('.vc-expansion-panel')).toBeNull();
    backend.expectNone(() => true);

    open();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe(query('.vc-expansion-panel')!.id);

    // Closing and reopening keeps the page already read rather than asking again.
    toggle.click();
    fixture.detectChanges();
    toggle.click();
    fixture.detectChanges();
    backend.expectNone(() => true);
    expect(query('.vc-expansion-table')).not.toBeNull();
  });

  it('forwards the active interface language and reloads an open preview when the language changes', () => {
    create();
    open();
    TestBed.inject(TranslateService).use('hu');
    fixture.detectChanges();
    flush(expectPage({limit: '50', offset: '0', lang: 'hu'}), page());
  });

  it('names caDSR as the source of a permissible value, and no source for another answer the constraint defines', () => {
    create();
    fixture.componentRef.setInput('entries', ['https://repo.metadatacenter.org/cadsr/value-domains/1/codes/Alive',
      'https://example.org/values/other'].map(termIri => ({type: 'class', termType: 'value', termIri, sourceAcronym: 'caDSR'})));
    const own = {code: null, system: null, version: null, sourceAcronym: 'caDSR'} as Partial<ExpandedTermMember>;
    open(page({members: [
      member(1, {...own, iri: 'https://repo.metadatacenter.org/cadsr/value-domains/1/codes/Alive'}),
      member(2, {...own, iri: 'https://example.org/values/other'}),
    ]}));
    const sources = [...host().querySelectorAll('.vc-expansion-table tbody tr')]
      .map((row) => row.querySelectorAll('td')[2].textContent?.trim());
    expect(sources).toEqual(['caDSR', '—']);
  });

  it('renders each member with its label, obsolete badge, code, source and IRI, and the range shown', () => {
    create();
    open(page({
      total: 3,
      members: [
        member(66, {display: 'epithelial cell'}),
        member(67, {display: 'retired cell', inactive: true, system: null}),
        {iri: 'http://example.org/term/x', inactive: false},
      ],
    }));

    const rows = Array.from(host().querySelectorAll('.vc-expansion-table tbody tr'));
    expect(rows.length).toBe(3);
    const cells = (row: Element) => Array.from(row.querySelectorAll('td')).map((td) => td.textContent?.replace(/\s+/g, ' ').trim());
    expect(cells(rows[0])).toEqual([
      'epithelial cell',
      'CL:0000066',
      'CLhttp://purl.obolibrary.org/obo/cl.owl',
      'http://purl.obolibrary.org/obo/CL_0000066',
    ]);
    // The acronym, then the system on a line of its own.
    expect(rows[0].querySelector('td:nth-child(3) > span')?.textContent?.trim()).toBe('CL');
    expect(rows[0].querySelector('.vc-expansion-system')?.textContent?.trim()).toBe('http://purl.obolibrary.org/obo/cl.owl');
    expect(rows[0].querySelector('.vc-expansion-obsolete')).toBeNull();
    expect(rows[1].querySelector('.vc-expansion-obsolete')?.textContent?.trim()).toBe('Obsolete');
    expect(cells(rows[1])[2]).toBe('CL');
    expect(rows[1].querySelector('.vc-expansion-system')).toBeNull();
    expect(cells(rows[2])).toEqual(['—', '—', '—', 'http://example.org/term/x']);
    expect(Array.from(host().querySelectorAll('.vc-expansion-table th')).map((th) => th.textContent?.trim())).toEqual([
      'Display label', 'Code', 'System / Source', 'IRI',
    ]);
    expect(query('.vc-expansion-range')!.textContent?.trim()).toBe('Showing 1–3 of 3 terms');
    expect(query('.vc-expansion-capped')).toBeNull();
    expect(query('.vc-expansion-diagnostics')).toBeNull();
    expect(query('.vc-expansion-pager')).toBeNull();
  });

  it('uses singular term phrasing when the expansion returns one term', () => {
    create();
    open(page({
      total: 1,
      members: [member(66, {display: 'epithelial cell'})],
    }));

    expect(query('.vc-expansion-range')!.textContent?.trim()).toBe('Showing 1–1 of 1 term');
  });

  it('states the filter input contract and sends the submitted filter from the first page', () => {
    create();
    open();
    const input = query<HTMLInputElement>('.vc-expansion-filter')!;
    expect(input.type).toBe('search');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.placeholder).toBe('Label or code');
    expect(query<HTMLLabelElement>('.vc-expansion-label')!.htmlFor).toBe(input.id);

    input.value = '  epithelial ';
    query<HTMLButtonElement>('.vc-expansion-submit')!.click();
    fixture.detectChanges();
    flush(expectPage({filter: 'epithelial', limit: '50', offset: '0'}), page({total: 0, members: []}));
    expect(text()).toContain('No terms match.');
    expect(query('.vc-expansion-downloads')).toBeNull();

    // Enter in the field submits the same form.
    input.value = 'cell';
    query<HTMLFormElement>('.vc-expansion-controls')!.dispatchEvent(new Event('submit', {cancelable: true}));
    fixture.detectChanges();
    flush(expectPage({filter: 'cell', limit: '50', offset: '0'}), page());
    expect(query('.vc-expansion-table')).not.toBeNull();
  });

  it('offers Active terms only only when the rules admit inactive terms, and sends activeOnly when checked', () => {
    create({includeInactive: false});
    open();
    expect(query('.vc-expansion-active-only')).toBeNull();

    fixture.componentRef.setInput('includeInactive', true);
    fixture.detectChanges();
    const checkbox = query<HTMLInputElement>('.vc-expansion-active-only')!;
    expect(checkbox.getAttribute('autocomplete')).toBe('off');
    expect(checkbox.getAttribute('spellcheck')).toBe('false');
    expect(checkbox.closest('label')!.textContent).toContain('Active terms only');

    checkbox.click();
    fixture.detectChanges();
    flush(expectPage({limit: '50', offset: '0', activeOnly: 'true'}), page());

    checkbox.click();
    fixture.detectChanges();
    flush(expectPage({limit: '50', offset: '0'}), page());
  });

  it('pages forward and back with Previous and Next, keeping the filter', () => {
    create();
    open(pageOf(0, 50, 120));
    expect(query('.vc-expansion-range')!.textContent?.trim()).toBe('Showing 1–50 of 120 terms');
    const previous = () => query<HTMLButtonElement>('.vc-expansion-previous')!;
    const next = () => query<HTMLButtonElement>('.vc-expansion-next')!;
    expect(previous().disabled).toBe(true);
    expect(next().disabled).toBe(false);

    query<HTMLInputElement>('.vc-expansion-filter')!.value = 'cell';
    query<HTMLButtonElement>('.vc-expansion-submit')!.click();
    fixture.detectChanges();
    flush(expectPage({filter: 'cell', limit: '50', offset: '0'}), pageOf(0, 50, 120));

    next().click();
    fixture.detectChanges();
    flush(expectPage({filter: 'cell', limit: '50', offset: '50'}), pageOf(50, 50, 120));
    expect(query('.vc-expansion-range')!.textContent?.trim()).toBe('Showing 51–100 of 120 terms');

    next().click();
    fixture.detectChanges();
    flush(expectPage({filter: 'cell', limit: '50', offset: '100'}), pageOf(100, 20, 120));
    expect(query('.vc-expansion-range')!.textContent?.trim()).toBe('Showing 101–120 of 120 terms');
    expect(next().disabled).toBe(true);
    expect(previous().disabled).toBe(false);

    previous().click();
    fixture.detectChanges();
    flush(expectPage({filter: 'cell', limit: '50', offset: '50'}), pageOf(50, 50, 120));
  });

  it('states the safety limit when the server capped the total', () => {
    create();
    open(pageOf(0, 50, 50000, {totalCapped: true}));
    expect(query('.vc-expansion-capped')!.textContent?.trim()).toBe(
      'Showing up to the 50,000-term safety limit; additional matching terms were not enumerated.',
    );
    expect(query('.vc-expansion-range')!.textContent?.trim()).toBe('Showing 1–50 of 50,000 terms');
  });

  it('reports an unavailable expansion with its diagnostics and shows no table or downloads', () => {
    create();
    open(page({status: 'unavailable', total: 0, members: [], diagnostics: ['Terminology server unreachable']}));
    const banner = query('.vc-expansion-diagnostics')!;
    expect(banner.classList).toContain('vc-expansion-unavailable');
    expect(banner.textContent).toContain('Term expansion is not available for this value constraint.');
    expect(banner.textContent).toContain('Terminology server unreachable');
    expect(query('.vc-expansion-table')).toBeNull();
    expect(query('.vc-expansion-downloads')).toBeNull();
    expect(text()).not.toContain('No terms match.');
  });

  it('shows diagnostics of a complete expansion beside its terms', () => {
    create();
    open(page({diagnostics: ['Ontology MONDO skipped: no snapshot']}));
    const banner = query('.vc-expansion-diagnostics')!;
    expect(banner.classList).not.toContain('vc-expansion-unavailable');
    expect(banner.textContent).toContain('The terminology server reported:');
    expect(banner.textContent).toContain('Ontology MONDO skipped: no snapshot');
    expect(query('.vc-expansion-table')).not.toBeNull();
  });

  it('survives a failed request with an error notice and recovers on the next request', () => {
    create();
    query<HTMLButtonElement>('.vc-expansion-toggle')!.click();
    fixture.detectChanges();
    expectPage({limit: '50', offset: '0'}).flush({message: 'boom'}, {status: 502, statusText: 'Bad Gateway'});
    fixture.detectChanges();
    expect(query('.vc-expansion-error')!.textContent).toContain('Could not load the expanded terms.');
    expect(query('.vc-expansion-error')!.textContent).toContain('HTTP 502');
    expect(query('.vc-expansion-table')).toBeNull();
    expect(query('.vc-expansion-filter')).not.toBeNull();

    query<HTMLButtonElement>('.vc-expansion-submit')!.click();
    fixture.detectChanges();
    expectPage({limit: '50', offset: '0'}).error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(query('.vc-expansion-error')!.textContent).not.toContain('HTTP');

    query<HTMLButtonElement>('.vc-expansion-submit')!.click();
    fixture.detectChanges();
    flush(expectPage({limit: '50', offset: '0'}), page());
    expect(query('.vc-expansion-error')).toBeNull();
    expect(query('.vc-expansion-table')).not.toBeNull();
  });

  it('escapes CSV fields as RFC 4180 requires and writes the documented columns', () => {
    expect(csvField(null)).toBe('');
    expect(csvField(undefined)).toBe('');
    expect(csvField('plain')).toBe('plain');
    expect(csvField(false)).toBe('false');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('two\nlines')).toBe('"two\nlines"');
    expect(csvField('cr\rhere')).toBe('"cr\rhere"');

    const csv = expansionMembersToCsv([
      member(1, {display: 'cell, "epithelial"', inactive: true}),
      {iri: 'http://example.org/x', inactive: false, code: null},
    ]);
    expect(csv).toBe(
      'iri,code,display,system,version,inactive,sourceAcronym\r\n' +
      'http://purl.obolibrary.org/obo/CL_0000001,CL:0000001,"cell, ""epithelial""",' +
      'http://purl.obolibrary.org/obo/cl.owl,2026-01,true,CL\r\n' +
      'http://example.org/x,,,,,false,\r\n',
    );

    const json = JSON.parse(expansionDownloadToJson({
      status: 'complete', total: 1, totalCapped: false, truncated: false, members: [member(1)], diagnostics: [],
    }));
    expect(Object.keys(json)).toEqual(['status', 'total', 'totalCapped', 'truncated', 'members', 'diagnostics']);
  });

  it('downloads every matching term as CSV in pages of 200 with the current filter', async () => {
    create();
    open(pageOf(0, 50, 450));
    query<HTMLInputElement>('.vc-expansion-filter')!.value = 'cell';
    query<HTMLButtonElement>('.vc-expansion-submit')!.click();
    fixture.detectChanges();
    flush(expectPage({filter: 'cell', limit: '50', offset: '0'}), pageOf(0, 50, 450));

    query<HTMLButtonElement>('.vc-expansion-download-csv')!.click();
    fixture.detectChanges();
    expect(query<HTMLButtonElement>('.vc-expansion-download-json')!.disabled).toBe(true);
    const requests = await answerDownload((offset) => pageOf(offset, Math.min(200, 450 - offset), 450));
    expect(requests).toEqual([{offset: 0, limit: 200}, {offset: 200, limit: 200}, {offset: 400, limit: 200}]);

    expect(saveFile).toHaveBeenCalledTimes(1);
    const [content, type, name] = saveFile.mock.calls[0];
    expect(type).toBe('text/csv;charset=utf-8');
    expect(name).toBe('Epithelial-cell-types-expanded-terms.csv');
    const lines = (content as string).split('\r\n');
    expect(lines[0]).toBe('iri,code,display,system,version,inactive,sourceAcronym');
    expect(lines.length).toBe(452);
    expect(lines[450]).toContain('CL_0000450');
    expect(query('.vc-expansion-download-truncated')).toBeNull();
    expect(query<HTMLButtonElement>('.vc-expansion-download-json')!.disabled).toBe(false);
  });

  it('stops a JSON download at 5,000 terms and says the file is truncated', async () => {
    create();
    open(pageOf(0, 50, 7000));
    query<HTMLButtonElement>('.vc-expansion-download-json')!.click();
    const requests = await answerDownload((offset, limit) => pageOf(offset, limit, 7000));
    expect(requests.length).toBe(25);
    expect(requests.at(-1)).toEqual({offset: 4800, limit: 200});

    const [content, type, name] = saveFile.mock.calls[0];
    expect(type).toBe('application/json;charset=utf-8');
    expect(name).toBe('Epithelial-cell-types-expanded-terms.json');
    const json = JSON.parse(content as string);
    expect(json).toMatchObject({status: 'complete', total: 7000, totalCapped: false, truncated: true, diagnostics: []});
    expect(json.members.length).toBe(5000);
    expect(query('.vc-expansion-download-truncated')!.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'The download holds the first 5,000 of 7,000 matching terms; downloads stop at the row limit.',
    );
  });

  it('marks a download of a capped expansion as truncated and states the safety limit', async () => {
    create();
    open(pageOf(0, 50, 50000, {totalCapped: true}));
    query<HTMLButtonElement>('.vc-expansion-download-json')!.click();
    await answerDownload((offset, limit) => pageOf(offset, limit, 50000, {totalCapped: true}));
    const json = JSON.parse(saveFile.mock.calls[0][0] as string);
    expect(json).toMatchObject({totalCapped: true, truncated: true, total: 50000});
    const notice = query('.vc-expansion-download-truncated')!.textContent!;
    expect(notice).toContain('The download holds the first 5,000 of 50,000 matching terms');
    expect(notice).toContain('50,000-term safety limit');
  });

  it('records an unavailable status and diagnostics in a JSON download', async () => {
    create();
    open(pageOf(0, 50, 300));
    query<HTMLButtonElement>('.vc-expansion-download-json')!.click();
    await answerDownload((offset, limit) => offset === 0
      ? pageOf(0, limit, 300, {diagnostics: ['slow source']})
      : page({status: 'unavailable', total: 300, members: [], diagnostics: ['source went away']}));
    const json = JSON.parse(saveFile.mock.calls[0][0] as string);
    expect(json.status).toBe('unavailable');
    expect(json.truncated).toBe(true);
    expect(json.members.length).toBe(200);
    expect(json.diagnostics).toEqual(['slow source', 'source went away']);
  });

  it('reports a failed download without breaking the preview', async () => {
    create();
    open(pageOf(0, 50, 300));
    query<HTMLButtonElement>('.vc-expansion-download-csv')!.click();
    await answerDownload(() => new Error('down'));
    expect(saveFile).not.toHaveBeenCalled();
    expect(query('.vc-expansion-error')!.textContent).toContain('Could not download the expanded terms.');
    expect(query('.vc-expansion-table')).not.toBeNull();
    expect(query<HTMLButtonElement>('.vc-expansion-download-csv')!.disabled).toBe(false);
  });

  it('hides CSV and JSON downloads in folder preview mode', () => {
    create({preview: true});
    open(pageOf(0, 50, 120));
    expect(query('.vc-expansion-table')).not.toBeNull();
    expect(query('.vc-expansion-downloads')).toBeNull();
  });

  it('resets the active filter when the search input is cleared', () => {
    create();
    open();
    const input = query<HTMLInputElement>('.vc-expansion-filter')!;
    input.value = 'cell';
    query<HTMLButtonElement>('.vc-expansion-submit')!.click();
    fixture.detectChanges();
    flush(expectPage({filter: 'cell', limit: '50', offset: '0'}), page());

    input.value = '';
    input.dispatchEvent(new Event('search'));
    fixture.detectChanges();
    flush(expectPage({limit: '50', offset: '0'}), page());
    expect(component.filter).toBe('');
  });

  it('closes and forgets the preview when the page moves to another value constraint', () => {
    create();
    open();
    fixture.componentRef.setInput('valueConstraintId', sampleId.replace('0001', '0002'));
    fixture.detectChanges();
    expect(component.open).toBe(false);
    expect(component.response).toBeNull();
    expect(query('.vc-expansion-panel')).toBeNull();
  });
});
