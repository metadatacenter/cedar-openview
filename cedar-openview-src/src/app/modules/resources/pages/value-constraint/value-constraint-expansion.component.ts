import {
  afterNextRender,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  Injector,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import {firstValueFrom, Subscription} from 'rxjs';
import {TranslateService} from '@ngx-translate/core';
import {ValueConstraintExpansionService} from '../../../../services/value-constraint-expansion.service';
import {
  ExpandedTermMember,
  ValueConstraintExpansionParams,
  ValueConstraintExpansionResponse,
} from '../../../../shared/model/value-constraint.model';
import {fileStem, saveFile} from '../../../shared/util/file-download';
import {answerRegistry, listedMember} from './list-answer';

/** Terms one preview page shows. */
export const EXPANSION_PAGE_SIZE = 50;
/** Terms one download request asks for: the most the endpoint returns at once. */
export const EXPANSION_DOWNLOAD_PAGE_SIZE = 200;
/** The most terms a download holds. */
export const EXPANSION_DOWNLOAD_ROW_LIMIT = 5000;

/** The columns of a CSV download, in order. */
export const EXPANSION_CSV_COLUMNS: ReadonlyArray<keyof ExpandedTermMember> = [
  'iri',
  'code',
  'display',
  'system',
  'version',
  'inactive',
  'sourceAcronym',
];

/** What a download holds: the members read, and whether they are every member that matched. */
export interface ExpansionDownload {
  status: ValueConstraintExpansionResponse['status'];
  total: number;
  totalCapped: boolean;
  /** True when the file holds fewer terms than matched, because of either limit. */
  truncated: boolean;
  members: ExpandedTermMember[];
  diagnostics: string[];
}

/** The notice shown after a download that does not hold every matching term. */
export interface ExpansionDownloadNotice {
  count: number;
  total: number;
  rowLimitReached: boolean;
  totalCapped: boolean;
}

/**
 * One RFC 4180 field. A value holding a comma, a double quote, a carriage return or a line feed is
 * quoted, and each double quote in it doubled. A missing value is an empty field.
 */
export function csvField(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A CSV document of `members`, a header row first, each record ended by CRLF as RFC 4180 states. */
export function expansionMembersToCsv(members: ReadonlyArray<ExpandedTermMember>): string {
  const rows = [EXPANSION_CSV_COLUMNS.join(',')];
  for (const member of members) {
    rows.push(EXPANSION_CSV_COLUMNS.map((column) => csvField(member[column])).join(','));
  }
  return rows.map((row) => row + '\r\n').join('');
}

/** The JSON document of a download. */
export function expansionDownloadToJson(download: ExpansionDownload): string {
  const {status, total, totalCapped, truncated, members, diagnostics} = download;
  return JSON.stringify({status, total, totalCapped, truncated, members, diagnostics}, null, 2) + '\n';
}

/** A response with every field the template reads present, whatever the server left out. */
export function normalizeExpansionResponse(raw: Partial<ValueConstraintExpansionResponse> | null | undefined):
  ValueConstraintExpansionResponse {
  const members = Array.isArray(raw?.members) ? raw.members.filter((member) => !!member && !!member.iri) : [];
  return {
    status: raw?.status === 'unavailable' ? 'unavailable' : 'complete',
    total: typeof raw?.total === 'number' && raw.total >= 0 ? raw.total : members.length,
    totalCapped: raw?.totalCapped === true,
    offset: typeof raw?.offset === 'number' && raw.offset >= 0 ? raw.offset : 0,
    limit: typeof raw?.limit === 'number' ? raw.limit : members.length,
    members: members.map((member) => ({...member, inactive: member.inactive === true})),
    diagnostics: Array.isArray(raw?.diagnostics)
      ? raw.diagnostics.filter((d): d is string => typeof d === 'string' && d.length > 0)
      : [],
  };
}

let nextPanelId = 0;

@Component({
  selector: 'app-value-constraint-expansion',
  templateUrl: './value-constraint-expansion.component.html',
  styleUrls: ['./value-constraint-expansion.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ValueConstraintExpansionComponent implements OnChanges, OnDestroy {
  /** The value constraint whose terms are previewed. */
  @Input({required: true}) valueConstraintId = '';
  /** The value constraint's name, which download file names start with. */
  @Input() valueConstraintName = '';
  /** Whether the rules admit inactive terms, which is when restricting to active ones means anything. */
  @Input() includeInactive = false;
  @Input() entries: unknown;
  /** Whether rendered inside a folder preview modal, which omits file exports. */
  @Input() preview = false;
  /** The line that says which terms are on show, above the first of them. */
  @ViewChild('range') range?: ElementRef<HTMLElement>;

  readonly pageSize = EXPANSION_PAGE_SIZE;
  readonly downloadRowLimit = EXPANSION_DOWNLOAD_ROW_LIMIT;
  readonly panelId = `vc-expansion-panel-${++nextPanelId}`;
  readonly filterId = `vc-expansion-filter-${nextPanelId}`;

  open = false;
  filter = '';
  activeOnly = false;
  offset = 0;
  loading = false;
  response: ValueConstraintExpansionResponse | null = null;
  /** The HTTP status of a failed page request; 0 when the request never reached the server. */
  errorStatus: number | null = null;

  downloading: 'csv' | 'json' | null = null;
  downloadFailed = false;
  downloadNotice: ExpansionDownloadNotice | null = null;

  private readonly expansion = inject(ValueConstraintExpansionService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  private readonly translate = inject(TranslateService);
  private pageRequest?: Subscription;
  private readonly langChanges: Subscription;
  private generation = 0;

  constructor() {
    this.langChanges = this.translate.onLangChange.subscribe(() => {
      if (this.open && this.valueConstraintId) {
        this.load();
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['valueConstraintId'] && !changes['valueConstraintId'].firstChange) {
      this.reset();
    }
    if (changes['includeInactive'] && !this.includeInactive) {
      this.activeOnly = false;
    }
  }

  ngOnDestroy(): void {
    this.generation++;
    this.pageRequest?.unsubscribe();
    this.langChanges.unsubscribe();
  }

  /** Opening the panel the first time reads the first page; nothing is requested before. */
  toggle(): void {
    this.open = !this.open;
    if (this.open && !this.response && !this.loading) {
      this.load();
    }
  }

  applyFilter(value: string): void {
    this.filter = value.trim();
    this.offset = 0;
    this.load();
  }

  /** Resets an active filter when the user clears the search box (including via the native `×` button). */
  onFilterInput(value: string): void {
    if (value === '' && this.filter !== '') {
      this.applyFilter('');
    }
  }

  /** Handles the native search-input clear event (`×` button or Escape). */
  onFilterSearch(value: string): void {
    const trimmed = value.trim();
    if (trimmed !== this.filter) {
      this.applyFilter(trimmed);
    }
  }

  /** Locale-aware integer formatting (e.g. `5,000` in English, `5 000` in Hungarian). */
  formatNumber(value: number): string {
    const lang = (this.translate.getCurrentLang() || this.translate.getFallbackLang() || 'en').trim() || 'en';
    try {
      return new Intl.NumberFormat(lang).format(value);
    } catch {
      return String(value);
    }
  }

  setActiveOnly(value: boolean): void {
    this.activeOnly = value;
    this.offset = 0;
    this.load();
  }

  previous(): void {
    if (!this.hasPrevious) return;
    this.turnTo(Math.max(0, this.offset - this.pageSize));
  }

  next(): void {
    if (!this.hasNext) return;
    this.turnTo(this.offset + this.pageSize);
  }

  /** Show another page of terms and take the reader to its beginning, which is above the pager. */
  private turnTo(offset: number): void {
    this.offset = offset;
    this.load(() => afterNextRender(() => {
      const range = this.range?.nativeElement;
      range?.focus({preventScroll: true});
      range?.scrollIntoView({block: 'start'});
    }, {injector: this.injector}));
  }

  get members(): ExpandedTermMember[] {
    return this.response?.members ?? [];
  }

  get unavailable(): boolean {
    return this.response?.status === 'unavailable';
  }

  get diagnostics(): string[] {
    return this.response?.diagnostics ?? [];
  }

  get hasPrevious(): boolean {
    return !this.loading && this.offset > 0;
  }

  get hasNext(): boolean {
    return !this.loading && !!this.response && this.offset + this.members.length < this.response.total;
  }

  get rangeFrom(): number {
    return this.members.length > 0 ? this.offset + 1 : 0;
  }

  get rangeTo(): number {
    return this.offset + this.members.length;
  }

  /** The source column: the acronym, then the system where it says something more. */
  sourceOf(member: ExpandedTermMember): {acronym: string; system: string} {
    // An answer the constraint itself defines is read from no release and belongs to no vocabulary.
    if (!member.version && !member.system && listedMember(this.entries, member)) {
      return {acronym: answerRegistry(member.iri)[0] ?? '', system: ''};
    }
    const acronym = member.sourceAcronym ?? '';
    const system = member.system && member.system !== acronym ? member.system : '';
    return {acronym, system};
  }

  async download(format: 'csv' | 'json'): Promise<void> {
    if (this.downloading) return;
    const generation = this.generation;
    this.downloading = format;
    this.downloadFailed = false;
    this.downloadNotice = null;
    try {
      const result = await this.collect();
      if (generation !== this.generation) return;
      const stem = `${fileStem(this.valueConstraintName)}-expanded-terms`;
      if (format === 'csv') {
        this.saveFile(expansionMembersToCsv(result.members), 'text/csv;charset=utf-8', `${stem}.csv`);
      } else {
        this.saveFile(expansionDownloadToJson(result), 'application/json;charset=utf-8', `${stem}.json`);
      }
      if (result.truncated) {
        this.downloadNotice = {
          count: result.members.length,
          total: result.total,
          rowLimitReached: result.members.length >= this.downloadRowLimit,
          totalCapped: result.totalCapped,
        };
      }
    } catch {
      if (generation === this.generation) this.downloadFailed = true;
    } finally {
      if (generation === this.generation) {
        this.downloading = null;
        this.changeDetector.markForCheck();
      }
    }
  }

  /**
   * Every matching term, read in pages of 200 up to the 5,000-term download limit, with the current
   * filter and activity restriction. A page that reports the expansion unavailable ends the read.
   */
  async collect(): Promise<ExpansionDownload> {
    const members: ExpandedTermMember[] = [];
    const diagnostics: string[] = [];
    let status: ExpansionDownload['status'] = 'complete';
    let total = 0;
    let totalCapped = false;
    let offset = 0;
    // Snapshot the query inputs once so changing filter/activeOnly/lang mid-download never mixes pages.
    const snapshot = this.params(0, EXPANSION_DOWNLOAD_PAGE_SIZE);
    const id = this.valueConstraintId;
    while (members.length < this.downloadRowLimit) {
      const limit = Math.min(EXPANSION_DOWNLOAD_PAGE_SIZE, this.downloadRowLimit - members.length);
      const page = normalizeExpansionResponse(
        await firstValueFrom(this.expansion.expand(id, {...snapshot, offset, limit})),
      );
      for (const diagnostic of page.diagnostics) {
        if (!diagnostics.includes(diagnostic)) diagnostics.push(diagnostic);
      }
      total = page.total;
      totalCapped = totalCapped || page.totalCapped;
      if (page.status === 'unavailable') {
        status = 'unavailable';
        break;
      }
      members.push(...page.members.slice(0, this.downloadRowLimit - members.length));
      offset += page.members.length;
      if (page.members.length === 0 || offset >= total) break;
    }
    return {
      status,
      total,
      totalCapped,
      truncated: totalCapped || members.length < total,
      members,
      diagnostics,
    };
  }

  /** Hands a finished download to the browser. */
  protected saveFile = saveFile;

  private params(offset: number, limit: number): ValueConstraintExpansionParams {
    const params: ValueConstraintExpansionParams = {limit, offset};
    if (this.filter) params.filter = this.filter;
    if (this.includeInactive && this.activeOnly) params.activeOnly = true;
    const lang = (this.translate.getCurrentLang() ?? this.translate.getFallbackLang() ?? '').trim();
    if (lang) params.lang = lang;
    return params;
  }

  private load(shown?: () => void): void {
    this.pageRequest?.unsubscribe();
    this.loading = true;
    this.errorStatus = null;
    this.pageRequest = this.expansion
      .expand(this.valueConstraintId, this.params(this.offset, this.pageSize))
      .subscribe({
        next: (raw) => {
          this.response = normalizeExpansionResponse(raw);
          this.loading = false;
          this.changeDetector.markForCheck();
          shown?.();
        },
        error: (error: {status?: number}) => {
          this.response = null;
          this.errorStatus = typeof error?.status === 'number' ? error.status : 0;
          this.loading = false;
          this.changeDetector.markForCheck();
        },
      });
  }

  private reset(): void {
    this.generation++;
    this.pageRequest?.unsubscribe();
    this.open = false;
    this.filter = '';
    this.activeOnly = false;
    this.offset = 0;
    this.loading = false;
    this.response = null;
    this.errorStatus = null;
    this.downloading = null;
    this.downloadFailed = false;
    this.downloadNotice = null;
  }
}
