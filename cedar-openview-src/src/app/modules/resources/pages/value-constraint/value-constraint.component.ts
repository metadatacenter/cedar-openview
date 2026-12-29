import {ChangeDetectionStrategy, Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {cedarLink} from '../../../../services/cedar-link';
import {DataHandlerService} from '../../../../services/data-handler.service';
import {DataStoreService} from '../../../../services/data-store.service';
import {ValueConstraintArtifact} from '../../../../shared/model/value-constraint.model';
import {CedarPageComponent} from '../../../shared/components/base/cedar-page-component.component';
import {DataHandlerDataId} from '../../../shared/model/data-handler-data-id.model';
import {DataHandlerDataStatus} from '../../../shared/model/data-handler-data-status.model';
import {artifactLabel} from '../../../shared/util/artifact-label';

@Component({
  selector: 'app-value-constraint',
  templateUrl: './value-constraint.component.html',
  styleUrls: ['./value-constraint.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ValueConstraintComponent extends CedarPageComponent implements OnInit {
  valueConstraintId = '';
  valueConstraint?: ValueConstraintArtifact;
  /** The HTTP status of a failed load, 0 when no answer arrived; null while nothing has failed. */
  artifactStatus: number | null = null;
  cedarLink = '';

  constructor(
    router: Router,
    route: ActivatedRoute,
    dataStore: DataStoreService,
    dataHandler: DataHandlerService,
  ) {
    super(router, route, dataStore, dataHandler);
  }

  ngOnInit() {
    this.route.paramMap.subscribe((params) => {
      this.valueConstraintId = params.get('valueConstraintId') ?? '';
      this.load();
    });
  }

  /** Read what the page shows, for the first time or again after a failure. */
  load() {
    this.initDataHandler();
    this.valueConstraint = undefined;
    this.artifactStatus = null;
    this.cedarLink = cedarLink('value-constraint', this.valueConstraintId);
    this.dataHandler
      .requireId(DataHandlerDataId.VALUE_CONSTRAINT, this.valueConstraintId)
      .load(
        () => this.dataLoadedCallback(),
        (error: any, dataStatus: DataHandlerDataStatus) => this.dataErrorCallback(error, dataStatus),
      );
  }

  private dataLoadedCallback() {
    this.valueConstraint = this.dataStore.getValueConstraint(this.valueConstraintId);
    if (this.valueConstraint) this.pageTitle.show(artifactLabel(this.valueConstraint));
    this.contentRendered();
  }

  private dataErrorCallback(error: any, _dataStatus: DataHandlerDataStatus) {
    this.artifactStatus = error.status;
    this.contentRendered();
  }
}
