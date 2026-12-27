import { CeeLoader } from '../../../../services/cee-loader.service';
import {inject, Component, OnInit, ChangeDetectionStrategy, DestroyRef, ElementRef, ViewChild} from '@angular/core';
import {DataStoreService} from '../../../../services/data-store.service';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {ActivatedRoute, Router} from '@angular/router';
import {CedarPageComponent} from '../../../shared/components/base/cedar-page-component.component';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {TemplateInstance} from '../../../../shared/model/template-instance.model';
import {DataHandlerDataStatus} from '../../../shared/model/data-handler-data-status.model';
import {TemplateService} from '../../../../services/template.service';
import {cedarLink} from '../../../../services/cedar-link';
import {CeeConfigService} from '../../../../services/cee-config.service';
import {artifactLabel} from '../../../shared/util/artifact-label';
import {whenCeeRefuses} from '../../../shared/util/cee-refusal';

@Component({
  selector: 'app-template-instance',
  templateUrl: './template-instance.component.html',
  styleUrls: ['./template-instance.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class TemplateInstanceComponent extends CedarPageComponent implements OnInit {
  private readonly ceeLoader = inject(CeeLoader);
  private readonly destroyRef = inject(DestroyRef);

  templateInstanceId: string | null = null;
  instance?: TemplateInstance;
  /** Stable pair passed to CEE so Angular change detection does not re-trigger set-once inputs. */
  templateAndInstance?: {templateObject: any; instanceObject: TemplateInstance};
  /** The HTTP status of a failed load, 0 when no answer arrived; null while nothing has failed. */
  artifactStatus: number | null = null;
  templateStatus: number | null = null;
  cedarLink = '';
  /** Whether the editor refused the artifact, which it does when it cannot read it. */
  unreadable = false;

  @ViewChild('editor') set editor(editor: ElementRef<HTMLElement> | undefined) {
    if (editor) whenCeeRefuses(editor.nativeElement, () => { this.unreadable = true; this.contentRendered(); });
  }

  template: any = null;
  templateId: string | null = null;
  // The editor's header would name the template, so the page states what the metadata is itself.
  cfg = {...this.ceeConfig.value, previewMode: true, showTemplateDescription: false};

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
    this.templateStatus = null;
    this.unreadable = false;
    this.instance = undefined;
    this.template = null;
    this.templateAndInstance = undefined;
    this.templateInstanceId = this.route.snapshot.paramMap.get('templateInstanceId');
    this.cedarLink = cedarLink('instance', this.templateInstanceId);
    this.dataHandler
      .requireId(DataHandlerDataId.TEMPLATE_INSTANCE, this.templateInstanceId ?? '')
      .load(() => this.instanceLoadedCallback(this.templateInstanceId ?? ''),
        (error: any, dataStatus: DataHandlerDataStatus) => this.instanceErrorCallback(error, dataStatus));
  }

  private instanceLoadedCallback(instanceId: string) {
    this.instance = this.dataStore.getTemplateInstance(this.templateInstanceId ?? '');
    this.templateId = TemplateService.isBasedOn(this.instance);

    this.dataHandler
      .requireId(DataHandlerDataId.TEMPLATE, this.templateId ?? '')
      .load(() => this.templateLoadedCallback(this.templateId ?? ''), (error: any, dataStatus: DataHandlerDataStatus) => this.templateErrorCallback(error, dataStatus));
  }

  private async templateLoadedCallback(templateId: string) {
    try {
      await this.ceeLoader.load();
    } catch {
      if (this.destroyRef.destroyed) return;
      this.artifactStatus = 0;
      this.contentRendered();
      return;
    }
    if (this.destroyRef.destroyed) return;
    this.template = this.dataStore.getTemplate(templateId);

    // if this is a default instance, save the template info
    if (!TemplateService.isBasedOn(this.instance)) {
      const schema = TemplateService.schemaOf(this.template);
      TemplateService.setBasedOn(this.instance, TemplateService.getId(schema));
      TemplateService.setName(this.instance, TemplateService.getName(schema));
      TemplateService.setHelp(this.instance, TemplateService.getHelp(schema));
    }
    if (this.instance && this.template) {
      this.templateAndInstance = {templateObject: this.template, instanceObject: this.instance};
      this.pageTitle.show(artifactLabel(this.instance));
    }
  }

  private instanceErrorCallback(error: any, dataStatus: DataHandlerDataStatus) {
    this.artifactStatus = error.status;
    this.contentRendered();
  }

  private templateErrorCallback(error: any, dataStatus: DataHandlerDataStatus) {
    this.templateStatus = error.status;
    this.contentRendered();
  }
}
