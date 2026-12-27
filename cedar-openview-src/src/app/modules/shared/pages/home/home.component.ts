import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {globalAppConfig} from '../../../../../environments/global-app-config';
import {PageTitleService} from '../../../../services/page-title.service';

/** What OpenView's bare address shows: what the application is for and how to reach something in it. */
@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class HomeComponent {
  readonly cedarUrl = globalAppConfig.workspaceUrl;

  constructor() {
    inject(PageTitleService).show('');
  }
}
