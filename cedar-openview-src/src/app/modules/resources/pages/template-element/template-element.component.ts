import { CeeLoader } from '../../../../services/cee-loader.service';
import {inject, Component, OnInit, ChangeDetectionStrategy, DestroyRef, ElementRef, ViewChild} from '@angular/core';
import {DataStoreService} from '../../../../services/data-store.service';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {ActivatedRoute, Router} from '@angular/router';
import {CedarPageComponent} from '../../../shared/components/base/cedar-page-component.component';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {TemplateElement} from '../../../../shared/model/template-element.model';
import {DataHandlerDataStatus} from '../../../shared/model/data-handler-data-status.model';
import {cedarLink} from '../../../../services/cedar-link';
import {CeeConfigService} from '../../../../services/cee-config.service';
import {whenCeeRefuses} from '../../../shared/util/cee-refusal';
import {artifactLabel} from '../../../shared/util/artifact-label';
import {elementAsTemplate} from '../../../shared/util/element-as-template';

@Component({
  selector: 'app-template-element',
  templateUrl: './template-element.component.html',
  styleUrls: ['./template-element.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class TemplateElementComponent extends CedarPageComponent implements OnInit {
  private readonly ceeLoader = inject(CeeLoader);
  private readonly destroyRef = inject(DestroyRef);

  templateElementId: string | null = null;
  template?: TemplateElement;
  /** The element as the transient template the editor renders. */
  form?: object;
  /** The HTTP status of a failed load, 0 when no answer arrived; null while nothing has failed. */
  artifactStatus: number | null = null;
  cedarLink = '';
  /** Whether the editor refused the element, which it does when it cannot read it. */
  unreadable = false;

  @ViewChild('editor') set editor(editor: ElementRef<HTMLElement> | undefined) {
    if (editor) whenCeeRefuses(editor.nativeElement, () => { this.unreadable = true; this.contentRendered(); });
  }

  // The page states the element's title and description, since the editor's header would call it a template. The
  // editor's download menu would save the transient template, so the page offers its own, which saves
  // the stored element.
  cfg = {...this.ceeConfig.value, previewMode: true, showTemplateDescription: false, showDownloadMenu: false};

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
    this.templateElementId = this.route.snapshot.paramMap.get('templateElementId');
    this.cedarLink = cedarLink('element', this.templateElementId);
    this.dataHandler
      .requireId(DataHandlerDataId.TEMPLATE_ELEMENT, this.templateElementId ?? '')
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
    this.template = this.dataStore.getTemplateElement(this.templateElementId ?? '');
    if (!this.template) return;
    this.form = elementAsTemplate(this.template);
    this.pageTitle.show(artifactLabel(this.template));
  }

  private dataErrorCallback(error: any, dataStatus: DataHandlerDataStatus) {
    this.artifactStatus = error.status;
    this.contentRendered();
  }
}
