import {ChangeDetectionStrategy, Component, inject, Input} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {CedarArtifact} from '../../../../shared/model/cedar-artifact.model';
import {artifactLabel} from '../../util/artifact-label';

type Labelled = Partial<CedarArtifact> & {'skos:prefLabel'?: string};

/**
 * The title of an element, field, value constraint or metadata page.
 *
 * A template page takes its title from the CEDAR Embeddable Editor's own header. That header gives
 * the name of the template it draws, whatever the page is about: an element reaches the editor as a
 * transient template, metadata is drawn as its template filled in, and the field element's header
 * gives only the field's label. These pages therefore hide the components' headers and state here
 * what they show, laid out as the editor lays out a template's.
 */
@Component({
  selector: 'app-artifact-heading',
  templateUrl: './artifact-heading.component.html',
  styleUrls: ['./artifact-heading.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ArtifactHeadingComponent {
  private readonly translate = inject(TranslateService);

  @Input({required: true}) artifact!: Labelled;
  @Input({required: true}) kind!: 'element' | 'field' | 'value-constraint' | 'instance';
  /** The template metadata was filled in with, whose version and status the heading then states. */
  @Input() template: Labelled | null = null;
  /** Whether to give the artifact's description, on a page that does not show it anywhere else. */
  @Input() describe = false;

  readonly labelOf = artifactLabel;

  get label(): string {
    return artifactLabel(this.artifact) || this.translate.instant('FolderContent.Types.' + this.kind);
  }

  get description(): string {
    return (this.describe && this.artifact['schema:description']?.trim()) || '';
  }

  /** What has the version, and the version when it states one, worded as the editor words a template's. */
  get version(): string {
    const kind = this.template ? 'template' : this.kind;
    const version = (this.template ?? this.artifact)['pav:version'];
    if (version) return this.translate.instant('Heading.Versions.' + kind, {version});
    return this.template ? '' : this.translate.instant('FolderContent.Types.' + kind);
  }

  /** The translation key of the publication status. */
  get status(): string | null {
    const status = (this.template ?? this.artifact)['bibo:status'];
    if (status === 'bibo:published') return 'FolderContent.Statuses.published';
    if (status === 'bibo:draft') return 'FolderContent.Statuses.draft';
    return null;
  }
}
