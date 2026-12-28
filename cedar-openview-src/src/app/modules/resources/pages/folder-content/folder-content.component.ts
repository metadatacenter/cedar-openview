import {Component, inject, OnInit, ChangeDetectionStrategy} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {distinctUntilChanged, map, merge} from 'rxjs';
import {cedarLink, openViewRoute} from '../../../../services/cedar-link';
import {DataStoreService} from '../../../../services/data-store.service';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {FOLDER_PAGE_SIZE} from '../../../../services/rest-api-url.service';
import {ActivatedRoute, Router} from '@angular/router';
import {CedarPageComponent} from '../../../shared/components/base/cedar-page-component.component';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {DataHandlerDataStatus} from '../../../shared/model/data-handler-data-status.model';
import {FolderContent, FolderPathSegment, FolderResource} from '../../../../shared/model/folder-content.model';

@Component({
  selector: 'app-folder-content',
  templateUrl: './folder-content.component.html',
  styleUrls: ['./folder-content.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class FolderContentComponent extends CedarPageComponent implements OnInit {

  folderId = '';
  /** How many entries come before the page on show. */
  offset = 0;
  folderContents?: FolderContent;
  /** The artifact being previewed, or null while no preview is open. */
  preview: FolderResource | null = null;
  /** The HTTP status of a failed load, 0 when no answer arrived; null while nothing has failed. */
  folderStatus: number | null = null;
  cedarLink = '';

  readonly routeTo = openViewRoute;
  private readonly translate = inject(TranslateService);

  constructor(
    router: Router,
    route: ActivatedRoute,
    dataStore: DataStoreService,
    dataHandler: DataHandlerService
  ) {
    super(router, route, dataStore, dataHandler);
  }

  ngOnInit() {
    // Moving from one folder or page to another reuses this component, Back and Forward included, so
    // it follows the route. The snapshot already holds both halves of an address when either changes.
    merge(this.route.paramMap, this.route.queryParamMap).pipe(
      map(() => {
        const {paramMap, queryParamMap} = this.route.snapshot;
        return {
          folderId: paramMap.get('folderId') ?? '',
          offset: Math.max(0, Math.trunc(Number(queryParamMap.get('offset'))) || 0),
        };
      }),
      distinctUntilChanged((a, b) => a.folderId === b.folderId && a.offset === b.offset),
    ).subscribe(({folderId, offset}) => {
      this.folderId = folderId;
      this.offset = offset;
      this.load();
    });
  }

  load() {
    this.initDataHandler();
    this.folderContents = undefined;
    this.folderStatus = null;
    this.preview = null;
    this.cedarLink = cedarLink('folder', this.folderId);
    this.dataHandler
      .requireId(DataHandlerDataId.FOLDER_CONTENTS, this.folderId, this.offset)
      .load(() => this.dataLoadedCallback(), (error: any, dataStatus: DataHandlerDataStatus) => this.dataErrorCallback(error, dataStatus));
  }

  private dataLoadedCallback() {
    this.contentRendered();
    this.folderContents = this.dataStore.getFolderContent(this.folderId, this.offset);
    this.pageTitle.show(this.name);
  }

  private dataErrorCallback(error: any, dataStatus: DataHandlerDataStatus) {
    this.contentRendered();
    this.folderStatus = error.status;
  }

  private static readonly ICONS: Readonly<Record<FolderResource['resourceType'], string>> = {
    folder: 'artifact-folder',
    template: 'artifact-template',
    element: 'artifact-element',
    field: 'artifact-field',
    instance: 'artifact-instance',
    'value-constraint': 'field-multi-list',
  };

  /** The folder's name, which ends its path. */
  get name(): string {
    const raw = this.folderContents?.folder?.['schema:name'] ?? this.folderContents?.pathInfo.at(-1)?.['schema:name'];
    return raw?.trim() ? raw : this.unnamedLabel();
  }

  get description(): string {
    return this.folderContents?.folder?.['schema:description']?.trim() ?? '';
  }

  /** The public folders above this one, the highest first. */
  get ancestors(): FolderPathSegment[] {
    return this.folderContents?.pathInfo.slice(0, -1) ?? [];
  }

  /** Folders first, then artifacts, each in the order the server returned them. */
  get resources(): FolderResource[] {
    const resources = this.folderContents?.['resources'] ?? [];
    return [
      ...resources.filter((r) => r['resourceType'] === 'folder'),
      ...resources.filter((r) => r['resourceType'] !== 'folder'),
    ];
  }

  /** Non-negative total entry count reported for the folder. */
  get safeTotalCount(): number {
    return Math.max(0, this.folderContents?.totalCount ?? 0);
  }

  /** Accessible label for an ancestor folder breadcrumb segment. */
  folderLabel(folder: FolderPathSegment): string {
    const raw = folder['schema:name'];
    return raw?.trim() ? raw : this.unnamedLabel();
  }

  /** Accessible label for a folder entry, falling back when `schema:name` is missing. */
  resourceLabel(resource: FolderResource): string {
    const raw = resource['schema:name']?.trim();
    return raw || this.unnamedLabel();
  }

  private unnamedLabel(): string {
    const translated = this.translate.instant('FolderContent.Unnamed');
    return translated && translated !== 'FolderContent.Unnamed' ? translated : 'Untitled';
  }

  /** Locale-aware integer formatting for counts and ranges. */
  formatNumber(value: number): string {
    const lang = (this.translate.getCurrentLang() || this.translate.getFallbackLang() || 'en').trim() || 'en';
    try {
      return new Intl.NumberFormat(lang).format(value);
    } catch {
      return String(value);
    }
  }

  /** Whether the folder holds more than one page shows. */
  get paged(): boolean {
    const {resources} = this.folderContents ?? {resources: []};
    return this.safeTotalCount > resources.length;
  }

  /** The address of the page before this one, or null on the first. */
  get previousPage(): {offset: number | null} | null {
    if (this.offset === 0) return null;
    // An address past the end leads back to the last page rather than to another empty one.
    const last = Math.floor((Math.max(1, this.safeTotalCount) - 1) / FOLDER_PAGE_SIZE) * FOLDER_PAGE_SIZE;
    return {offset: Math.max(0, Math.min(this.offset - FOLDER_PAGE_SIZE, last)) || null};
  }

  /** The address of the page after this one, or null on the last. */
  get nextPage(): {offset: number} | null {
    const end = this.offset + (this.folderContents?.resources.length ?? 0);
    return end > this.offset && end < this.safeTotalCount ? {offset: end} : null;
  }

  icon(resource: FolderResource): string {
    return FolderContentComponent.ICONS[resource['resourceType']] ?? 'artifact-field';
  }

  /**
   * Fields, elements and templates are versioned; folders and instances are not. A server older than
   * this page states no version, so its cards show none but keep a versioned card's layout.
   */
  versioned(resource: FolderResource): boolean {
    return resource['resourceType'] === 'template' || resource['resourceType'] === 'element'
      || resource['resourceType'] === 'field' || resource['resourceType'] === 'value-constraint';
  }

  previewable(resource: FolderResource): boolean {
    return resource['resourceType'] !== 'folder';
  }

  /** The translation key of a publication status, or null when the server states none. */
  status(resource: FolderResource): string | null {
    const status = resource['bibo:status'];
    return status ? 'FolderContent.Statuses.' + status.replace('bibo:', '') : null;
  }
}
