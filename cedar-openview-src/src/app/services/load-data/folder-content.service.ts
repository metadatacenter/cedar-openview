import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {HttpClient} from '@angular/common/http';
import {RestApiUrlService} from '../rest-api-url.service';
import {Router} from '@angular/router';
import {GenericMultiLoaderService} from './generic-multi-loader';
import {TranslateService} from '@ngx-translate/core';
import {FolderContent} from '../../shared/model/folder-content.model';

@Injectable({
  providedIn: 'root'
})
export class FolderContentService extends GenericMultiLoaderService<FolderContent> {

  protected constructor(
    http: HttpClient,
    restApiUrl: RestApiUrlService,
    router: Router,
    translateService: TranslateService
  ) {
    super(http, restApiUrl, router, translateService);
  }

  getFolderContent(folderId: string, offset: number): Observable<FolderContent | null> | null {
    return this.getData(`${offset} ${folderId}`, this.restApiUrl.folderContent(folderId, offset));
  }
}
