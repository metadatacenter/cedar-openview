import {ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, Input} from '@angular/core';
import {JsonSourcePolicy} from 'cedar-model-typescript-library/policy';
import {CedarArtifact} from '../../../../shared/model/cedar-artifact.model';

/**
 * The download menu of an element or field page.
 *
 * The file is the stored artifact. An element reaches the CEDAR Embeddable Editor as a transient
 * template, so the editor's own download menu would save that template instead and stays hidden.
 */
@Component({
  selector: 'app-artifact-download',
  templateUrl: './artifact-download.component.html',
  styleUrls: ['./artifact-download.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ArtifactDownloadComponent {
  private readonly changeDetector = inject(ChangeDetectorRef);

  @Input({required: true}) artifact!: CedarArtifact;
  @Input({required: true}) kind!: 'element' | 'field';

  /** Whether the last attempt to write the artifact as YAML failed. */
  failed = false;

  downloadJson(): void {
    this.failed = false;
    this.save(JsonSourcePolicy.stringify(this.artifact, 2), 'application/json', `${this.stem()}.json`);
  }

  async downloadYaml(compact = false): Promise<void> {
    this.failed = false;
    try {
      const yaml = await this.toYaml(compact);
      this.save(yaml, 'application/yaml', `${this.stem()}${compact ? '-compact' : ''}.yaml`);
    } catch {
      this.failed = true;
    }
    this.changeDetector.markForCheck();
  }

  /** The library that reads and writes CEDAR YAML is large, so it loads when a visitor first asks for it. */
  private async toYaml(compact: boolean): Promise<string> {
    const {CedarReaders, CedarWriters} = await import('cedar-model-typescript-library');
    const source = JsonSourcePolicy.clone(this.artifact) as never;
    const readers = CedarReaders.json().getStrict();
    const writers = CedarWriters.yaml().getStrict();
    if (this.kind === 'element') {
      const {element} = readers.getTemplateElementReader().readFromObject(source);
      return writers.getTemplateElementWriter().getAsYamlString(element, compact);
    }
    const {field} = readers.getTemplateFieldReader().readFromObject(source);
    return writers.getFieldWriterForField(field).getAsYamlString(field, compact);
  }

  /** The artifact's own name and its kind. Anything a file name should not carry becomes a dash. */
  private stem(): string {
    const name = (this.artifact['schema:name'] ?? '')
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    return `${name || 'cedar'}-${this.kind}`;
  }

  private save(content: string, type: string, fileName: string): void {
    const url = URL.createObjectURL(new Blob([content], {type}));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }
}
