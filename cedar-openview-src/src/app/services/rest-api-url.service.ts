import { resourcePathId } from "../resource-address";
import {Injectable} from '@angular/core';
import {globalAppConfig} from "../../environments/global-app-config";
import {ValueConstraintExpansionParams} from "../shared/model/value-constraint.model";

/** The page sizes the expansion endpoint accepts. */
export const EXPANSION_MIN_LIMIT = 1;
export const EXPANSION_MAX_LIMIT = 200;

/** Entries one page of a folder shows, which is the most the server returns at once. */
export const FOLDER_PAGE_SIZE = 500;

@Injectable({
  providedIn: 'root'
})
export class RestApiUrlService {

  API_URL: string = globalAppConfig.apiUrl;

  private base() {
    return `${this.API_URL}`;
  }

  private templateFields() {
    return `${this.base()}template-fields`;
  }

  private templateElements() {
    return `${this.base()}template-elements`;
  }

  private templates() {
    return `${this.base()}templates`;
  }

  private templateInstances() {
    return `${this.base()}template-instances`;
  }

  private folderContents() {
    return `${this.base()}folders`;
  }

  private valueConstraints() {
    return `${this.base()}value-constraints`;
  }

  templateField(id: string) {
    return `${this.templateFields()}/${encodeURIComponent(resourcePathId(id))}`;
  }

  templateElement(id: string) {
    return `${this.templateElements()}/${encodeURIComponent(resourcePathId(id))}`;
  }

  template(id: string) {
    return `${this.templates()}/${encodeURIComponent(resourcePathId(id))}`;
  }

  templateInstance(id: string) {
    return `${this.templateInstances()}/${encodeURIComponent(resourcePathId(id))}`;
  }

  /** One page of a folder, its folders first and each kind by name, from the entry at `offset`. */
  folderContent(id: string, offset = 0) {
    const query = new URLSearchParams({sort: 'foldersFirst,name', limit: String(FOLDER_PAGE_SIZE)});
    if (offset > 0) query.set('offset', String(offset));
    return `${this.folderContents()}/${encodeURIComponent(resourcePathId(id))}?${query}`;
  }

  valueConstraint(id: string) {
    return `${this.valueConstraints()}/${encodeURIComponent(resourcePathId(id))}`;
  }

  /**
   * The expansion of a coded value constraint. A limit is clamped to the 1..200 the server accepts
   * and a negative offset to 0. A blank filter or language, and an unset flag, are left out.
   */
  valueConstraintExpand(id: string, params: ValueConstraintExpansionParams = {}) {
    const query = new URLSearchParams();
    const filter = params.filter?.trim();
    if (filter) query.set('filter', filter);
    if (params.limit != null && Number.isFinite(params.limit)) {
      const limit = Math.min(EXPANSION_MAX_LIMIT, Math.max(EXPANSION_MIN_LIMIT, Math.trunc(params.limit)));
      query.set('limit', String(limit));
    }
    if (params.offset != null && Number.isFinite(params.offset)) {
      query.set('offset', String(Math.max(0, Math.trunc(params.offset))));
    }
    if (params.activeOnly != null) query.set('activeOnly', String(params.activeOnly));
    const lang = params.lang?.trim();
    if (lang) query.set('lang', lang);
    const search = query.toString();
    return `${this.valueConstraint(id)}/expand${search ? '?' + search : ''}`;
  }

}
