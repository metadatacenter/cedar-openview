import { CeeLoader } from '../../../../services/cee-loader.service';
import {inject, Component, OnInit, ChangeDetectionStrategy, DestroyRef, ElementRef, ViewChild} from '@angular/core';
import {DataStoreService} from '../../../../services/data-store.service';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {ActivatedRoute, Router} from '@angular/router';
import {CedarPageComponent} from '../../../shared/components/base/cedar-page-component.component';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {Template} from '../../../../shared/model/template.model';
import {DataHandlerDataStatus} from '../../../shared/model/data-handler-data-status.model';
import {cedarLink} from '../../../../services/cedar-link';
import {CeeConfigService} from '../../../../services/cee-config.service';
import {whenCeeRefuses} from '../../../shared/util/cee-refusal';

@Component({
  selector: 'app-template',
  templateUrl: './template.component.html',
  styleUrls: ['./template.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class TemplateComponent extends CedarPageComponent implements OnInit {
  private readonly ceeLoader = inject(CeeLoader);
  private readonly destroyRef = inject(DestroyRef);

  templateId: string | null = null;
  template?: Template;
  /** The HTTP status of a failed load, 0 when no answer arrived; null while nothing has failed. */
  artifactStatus: number | null = null;
  cedarLink = '';
  /** Whether the editor refused the artifact, which it does when it cannot read it. */
  unreadable = false;

  @ViewChild('editor') set editor(editor: ElementRef<HTMLElement> | undefined) {
    if (editor) whenCeeRefuses(editor.nativeElement, () => { this.unreadable = true; this.contentRendered(); });
  }

  cfg = this.ceeConfig.value;

  constructor(
    router: Router,
    route: ActivatedRoute,
    dataStore: DataStoreService,
    dataHandler: DataHandlerService,
    private ceeConfig: CeeConfigService
  ) {
    super(router, route, dataStore, dataHandler);
  }

  ngOnInit() {
    this.load();
  }

  /** Read what the page shows, for the first time or again after a failure. */
  load() {
    this.initDataHandler();
    this.artifactStatus = null;
    this.unreadable = false;
    this.templateId = this.route.snapshot.paramMap.get('templateId');
    this.cedarLink = cedarLink('template', this.templateId);
    this.dataHandler
      .requireId(DataHandlerDataId.TEMPLATE, this.templateId ?? '')
      .load(() => this.dataLoadedCallback(), (error: any, dataStatus: DataHandlerDataStatus) => this.dataErrorCallback(error, dataStatus));
  }

  private async dataLoadedCallback() {
    try {
      await this.ceeLoader.load();
    } catch {
      if (this.destroyRef.destroyed) return;
      this.artifactStatus = 0;
      this.contentRendered();
      return;
    }
    if (this.destroyRef.destroyed) return;
    this.template = this.dataStore.getTemplate(this.templateId ?? '');
    if (this.template) this.pageTitle.show(this.template['schema:name']);
  }

  private dataErrorCallback(error: any, dataStatus: DataHandlerDataStatus) {
    this.artifactStatus = error.status;
    this.contentRendered();
  }
}


