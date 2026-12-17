import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {HttpClient} from '@angular/common/http';
import {RestApiUrlService} from '../rest-api-url.service';
import {Router} from '@angular/router';
import {GenericMultiLoaderService} from './generic-multi-loader';
import {ValueConstraintArtifact} from '../../shared/model/value-constraint.model';
import {TranslateService} from '@ngx-translate/core';

@Injectable({
  providedIn: 'root'
})
export class ValueConstraintService extends GenericMultiLoaderService<ValueConstraintArtifact> {

  protected constructor(
    http: HttpClient,
    restApiUrl: RestApiUrlService,
    router: Router,
    translateService: TranslateService
  ) {
    super(http, restApiUrl, router, translateService);
  }

  getValueConstraint(valueConstraintId: string): Observable<ValueConstraintArtifact | null> | null {
    return this.getData(valueConstraintId, this.restApiUrl.valueConstraint(valueConstraintId));
  }
}
