import {ChangeDetectionStrategy, Component, EventEmitter, inject, Input, OnInit, Output} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {PageTitleService} from '../../../../services/page-title.service';
import {ResourceKind} from '../../../../services/cedar-link';

/** Why the page shows this message in place of what was asked for. */
type Problem = 'NotPublic' | 'NotFound' | 'Unreadable' | 'Failed';

/**
 * What a page shows when it cannot show what was asked for. It says what happened in the reader's
 * words, and what they can do about it.
 */
@Component({
  selector: 'app-artifact-error',
  templateUrl: './artifact-error.component.html',
  styleUrls: ['./artifact-error.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ArtifactErrorComponent implements OnInit {

  /** What was asked for, or `page` for an address that leads nowhere. */
  @Input({required: true}) kind!: ResourceKind | 'page';
  /** The HTTP status of the failed request, 0 when no answer arrived. */
  @Input() status = 0;
  /** The metadata arrived, and the failure is its template's. */
  @Input() instanceTemplateError = false;
  /** Where a signed-in user opens it in CEDAR. */
  @Input() cedarLink = '';
  /** The artifact arrived, but CEDAR cannot read it, so it cannot be displayed. */
  @Input() unreadable = false;
  @Output() readonly retry = new EventEmitter<void>();

  private readonly translate = inject(TranslateService);
  private readonly pageTitle = inject(PageTitleService);

  ngOnInit() {
    this.pageTitle.show(() => this.title);
  }

  get problem(): Problem {
    if (this.kind === 'page') return 'NotFound';
    if (this.unreadable) return 'Unreadable';
    if (this.status === 401 || this.status === 403) return 'NotPublic';
    // An identifier the server cannot parse is a mistyped link, like one that names nothing.
    if (this.status === 404 || this.status === 400) return 'NotFound';
    return 'Failed';
  }

  get title(): string {
    if (this.kind === 'page') return this.translate.instant('ArtifactError.PageNotFound');
    // Metadata that is itself public is not described as missing or closed because its template is.
    const title = this.instanceTemplateError && this.problem !== 'Failed' ? 'Unreadable' : this.problem;
    return this.translate.instant('ArtifactError.' + title, {
      item: this.translate.instant('ArtifactError.This.' + this.kind),
    });
  }

  /** The translation key of the sentence below the title. */
  get detail(): string {
    if (this.kind === 'page') return 'PageNotFoundDetail';
    return (this.instanceTemplateError ? 'Template' : '') + this.problem + 'Detail';
  }
}
