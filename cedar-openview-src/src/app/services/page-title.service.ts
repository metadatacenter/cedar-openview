import {inject, Injectable} from '@angular/core';
import {Title} from '@angular/platform-browser';
import {TranslateService} from '@ngx-translate/core';

/**
 * The browser tab's title: what the page shows, then the application, as Workspace titles its pages.
 * It is written again when the interface's language changes.
 */
@Injectable({providedIn: 'root'})
export class PageTitleService {
  private readonly title = inject(Title);
  private readonly translate = inject(TranslateService);
  private name: () => string = () => '';

  constructor() {
    this.translate.onLangChange.subscribe(() => this.write());
  }

  /** The name on the page, or how to word it when it is translated. An empty one leaves the application's. */
  show(name: string | null | undefined | (() => string)): void {
    this.name = typeof name === 'function' ? name : () => name ?? '';
    this.write();
  }

  private write(): void {
    const application = this.translate.instant('App.WindowTitle') as string;
    const name = this.name().trim();
    this.title.setTitle(name ? `${name} – ${application}` : application);
  }
}
