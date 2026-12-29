import {Injectable} from '@angular/core';
import {Template} from '../shared/model/template.model';
import {TemplateField} from '../shared/model/template-field.model';
import {TemplateElement} from '../shared/model/template-element.model';
import {TemplateInstance} from '../shared/model/template-instance.model';
import {FolderContent} from '../shared/model/folder-content.model';
import {ValueConstraintArtifact} from '../shared/model/value-constraint.model';

@Injectable({
  providedIn: 'root'
})
export class DataStoreService {

  private readonly templateFieldMap: Map<string, TemplateField>;
  private readonly templateElementMap: Map<string, TemplateElement>;
  private readonly templateMap: Map<string, Template>;
  private readonly templateInstanceMap: Map<string, TemplateInstance>;
  private readonly folderContentMap: Map<string, FolderContent>;
  private readonly valueConstraintMap: Map<string, ValueConstraintArtifact>;

  constructor() {
    this.templateFieldMap = new Map<string, TemplateField>();
    this.templateElementMap = new Map<string, TemplateElement>();
    this.templateMap = new Map<string, Template>();
    this.templateInstanceMap = new Map<string, TemplateInstance>();
    this.folderContentMap = new Map<string, FolderContent>();
    this.valueConstraintMap = new Map<string, ValueConstraintArtifact>();
  }

  setTemplateField(templateFieldId: string, templateField: TemplateField) {
    this.templateFieldMap.set(templateFieldId, templateField);
  }

  getTemplateField(templateFieldId: string): TemplateField | undefined {
    return this.templateFieldMap.get(templateFieldId);
  }

  setTemplateElement(templateElementId: string, templateElement: TemplateElement) {
    this.templateElementMap.set(templateElementId, templateElement);
  }

  getTemplateElement(templateElementId: string): TemplateElement | undefined {
    return this.templateElementMap.get(templateElementId);
  }

  setTemplate(templateId: string, template: Template) {
    this.templateMap.set(templateId, template);
  }

  getTemplate(templateId: string): Template | undefined {
    return this.templateMap.get(templateId);
  }

  setTemplateInstance(templateInstanceId: string, templateInstance: TemplateInstance) {
    this.templateInstanceMap.set(templateInstanceId, templateInstance);
  }

  getTemplateInstance(templateInstanceId: string): TemplateInstance | undefined {
    return this.templateInstanceMap.get(templateInstanceId);
  }

  /** Keep one page of a folder, the one that starts at `offset`. */
  setFolderContent(folderId: string, offset: number, folderContent: FolderContent) {
    this.folderContentMap.set(`${offset} ${folderId}`, folderContent);
  }

  getFolderContent(folderId: string, offset: number) {
    return this.folderContentMap.get(`${offset} ${folderId}`);
  }

  setValueConstraint(valueConstraintId: string, valueConstraint: ValueConstraintArtifact) {
    this.valueConstraintMap.set(valueConstraintId, valueConstraint);
  }

  getValueConstraint(valueConstraintId: string): ValueConstraintArtifact | undefined {
    return this.valueConstraintMap.get(valueConstraintId);
  }
}
