import {HttpClient} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {
  ValueConstraintExpansionParams,
  ValueConstraintExpansionResponse,
} from '../shared/model/value-constraint.model';
import {RestApiUrlService} from './rest-api-url.service';

/** Reads the terms a coded value constraint admits, one page at a time. */
@Injectable({
  providedIn: 'root',
})
export class ValueConstraintExpansionService {
  private readonly http = inject(HttpClient);
  private readonly restApiUrl = inject(RestApiUrlService);

  expand(id: string, params: ValueConstraintExpansionParams): Observable<ValueConstraintExpansionResponse> {
    return this.http.get<ValueConstraintExpansionResponse>(this.restApiUrl.valueConstraintExpand(id, params));
  }
}
