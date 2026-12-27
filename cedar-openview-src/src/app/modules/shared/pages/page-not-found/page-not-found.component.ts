import {ChangeDetectionStrategy, Component} from '@angular/core';

/** What an address that leads nowhere shows. The address stays as it was typed, so it can be corrected. */
@Component({
  selector: 'app-page-not-found',
  template: '<app-artifact-error kind="page"></app-artifact-error>',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class PageNotFoundComponent {
}
