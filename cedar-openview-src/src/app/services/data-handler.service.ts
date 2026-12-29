import {Injectable} from '@angular/core';
import {Subscription} from 'rxjs';
import {DataHandlerDataStatus} from '../modules/shared/model/data-handler-data-status.model';
import {DataStoreService} from './data-store.service';
import {DataHandlerDataId} from '../modules/shared/model/data-handler-data-id.model';
import {SpinnerService} from './spinner.service';
import {TemplateService} from './load-data/template.service';
import {TemplateFieldService} from './load-data/template-field.service';
import {TemplateElementService} from './load-data/template-element.service';
import {TemplateInstanceService} from './load-data/template-instance.service';
import {FolderContent} from '../shared/model/folder-content.model';
import {FolderContentService} from './load-data/folder-content.service';
import {ValueConstraintService} from './load-data/value-constraint.service';

@Injectable({
  providedIn: 'root'
})
export class DataHandlerService {

  private dataIdMap: Map<string, DataHandlerDataStatus>;
  private subscriptions = new Subscription();
  private successCallback?: Function;
  private errorCallback?: Function;

  constructor(
    public dataStore: DataStoreService,
    public spinner: SpinnerService,
    private templateFieldService: TemplateFieldService,
    private templateElementService: TemplateElementService,
    private templateService: TemplateService,
    private templateInstanceService: TemplateInstanceService,
    private folderContentService: FolderContentService,
    private valueConstraintService: ValueConstraintService
  ) {
    this.dataIdMap = new Map<string, DataHandlerDataStatus>();
    this.successCallback = undefined;
    this.errorCallback = undefined;
  }

  reset(): DataHandlerService {
    this.subscriptions.unsubscribe();
    this.subscriptions = new Subscription();
    this.spinner.hide();
    this.dataIdMap.clear();
    this.successCallback = undefined;
    this.errorCallback = undefined;
    return this;
  }

  /** Ask for one resource, or for a folder's page that starts at `offset`. */
  requireId(dataId: DataHandlerDataId, id: string, offset = 0): DataHandlerService {
    const status: DataHandlerDataStatus = DataHandlerDataStatus.forDataIdAndId(dataId, id);
    status.offset = offset;
    this.dataIdMap.set(status.getKey() ?? '', status);
    return this;
  }

  load(successCallback?: Function, errorCallback?: Function) {
    this.spinner.show();
    this.successCallback = successCallback;
    this.errorCallback = errorCallback;
    this.dataIdMap.forEach((dataStatus: DataHandlerDataStatus) => {
      this.loadData(dataStatus);
    });
  }

  private loadData(dataStatus: DataHandlerDataStatus) {
    switch (dataStatus.dataId) {
      case DataHandlerDataId.TEMPLATE_FIELD:
        this.loadTemplateField(dataStatus);
        break;
      case DataHandlerDataId.TEMPLATE_ELEMENT:
        this.loadTemplateElement(dataStatus);
        break;
      case DataHandlerDataId.TEMPLATE:
        this.loadTemplate(dataStatus);
        break;
      case DataHandlerDataId.TEMPLATE_INSTANCE:
        this.loadTemplateInstance(dataStatus);
        break;
      case DataHandlerDataId.FOLDER_CONTENTS:
        this.loadFolderContent(dataStatus);
        break;
      case DataHandlerDataId.VALUE_CONSTRAINT:
        this.loadValueConstraint(dataStatus);
        break;
    }
  }

  private handleLoadError(error: any, dataStatus: DataHandlerDataStatus) {
    if (this.errorCallback != null) {
      this.errorCallback(error, dataStatus);
    }
    this.spinner.hide();
  }

  // Transport artifacts remain plain JSON. Adding a class prototype makes CEE ownership checks
  // reject otherwise readable data; exact numeric atoms are preserved as scalar values.
  private loadTemplateField(dataStatus: DataHandlerDataStatus) {
    const sub = this.templateFieldService.getTemplateField(dataStatus.id)
      ?.subscribe(templateField => {
          this.dataStore.setTemplateField(dataStatus.id, Object.assign({}, templateField));
          this.dataWasLoaded(dataStatus);
        },
        (error) => {
          this.handleLoadError(error, dataStatus);
        });
    if (sub) this.subscriptions.add(sub);
  }

  private loadTemplateElement(dataStatus: DataHandlerDataStatus) {
    const sub = this.templateElementService.getTemplateElement(dataStatus.id)
      ?.subscribe(templateElement => {
          this.dataStore.setTemplateElement(dataStatus.id, Object.assign({}, templateElement));
          this.dataWasLoaded(dataStatus);
        },
        (error) => {
          this.handleLoadError(error, dataStatus);
        });
    if (sub) this.subscriptions.add(sub);
  }

  private loadTemplate(dataStatus: DataHandlerDataStatus) {
    const sub = this.templateService.getTemplate(dataStatus.id)
      ?.subscribe(template => {
          this.dataStore.setTemplate(dataStatus.id, Object.assign({}, template));
          this.dataWasLoaded(dataStatus);
        },
        (error) => {
          this.handleLoadError(error, dataStatus);
        });
    if (sub) this.subscriptions.add(sub);
  }

  private loadTemplateInstance(dataStatus: DataHandlerDataStatus) {
    const sub = this.templateInstanceService.getTemplateInstance(dataStatus.id)
      ?.subscribe(templateInstance => {
          this.dataStore.setTemplateInstance(dataStatus.id, Object.assign({}, templateInstance));
          this.dataWasLoaded(dataStatus);
        },
        error => {
          this.handleLoadError(error, dataStatus);
        });
    if (sub) this.subscriptions.add(sub);
  }

  private loadFolderContent(dataStatus: DataHandlerDataStatus) {
    const sub = this.folderContentService.getFolderContent(dataStatus.id, dataStatus.offset)
      ?.subscribe(folderContent => {
          this.dataStore.setFolderContent(dataStatus.id, dataStatus.offset, Object.assign(new FolderContent(), folderContent));
          this.dataWasLoaded(dataStatus);
        },
        (error) => {
          this.handleLoadError(error, dataStatus);
        });
    if (sub) this.subscriptions.add(sub);
  }

  private loadValueConstraint(dataStatus: DataHandlerDataStatus) {
    const sub = this.valueConstraintService.getValueConstraint(dataStatus.id)
      ?.subscribe(valueConstraint => {
          this.dataStore.setValueConstraint(dataStatus.id, Object.assign({}, valueConstraint));
          this.dataWasLoaded(dataStatus);
        },
        (error) => {
          this.handleLoadError(error, dataStatus);
        });
    if (sub) this.subscriptions.add(sub);
  }

  private dataWasLoaded(dataStatus: DataHandlerDataStatus) {
    dataStatus.loaded = true;
    this.checkCompletion();
  }

  private checkCompletion() {
    let allLoaded = true;
    this.dataIdMap.forEach((dataStatus: DataHandlerDataStatus) => {
      if (dataStatus.loaded === false) {
        allLoaded = false;
      }
    });
    if (allLoaded) {
      this.spinner.hide();
      if (this.successCallback != null) {
        this.successCallback();
      }
    }
  }

}
