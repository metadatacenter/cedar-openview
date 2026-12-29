import {
  afterNextRender, ChangeDetectionStrategy, Component, DOCUMENT, effect, EffectRef, inject, Injector, Signal,
} from '@angular/core';
import {ViewportScroller} from '@angular/common';
import {Event, NavigationStart, Router, Scroll} from '@angular/router';
import {environment} from '../environments/environment';
import {LangChangeEvent, TranslateService} from '@ngx-translate/core';
import {LocalSettingsService} from './services/local-settings.service';
import {PageTitleService} from './services/page-title.service';


@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class AppComponent {

  activePage: {contentReady?: Signal<boolean>} | null = null;
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly scroller = inject(ViewportScroller);
  /** The place Back or Forward returns to, waiting for the page to draw what it holds. */
  private returning?: EffectRef;

  constructor(
    localSettings: LocalSettingsService,
    translateService: TranslateService,
    router: Router,
    pageTitle: PageTitleService
  ) {
    // Subscribe before choosing a language. The translations are in the bundle, so use() switches
    // language before it returns, and a later subscription would miss the change.
    translateService.onLangChange.subscribe((event: LangChangeEvent) => {
      // The page states the interface's language, so a screen reader reads it in that language.
      this.document.documentElement.lang = event.lang;
    });

    translateService.setFallbackLang(environment.fallbackLanguage);
    translateService.use(localSettings.getLanguage());
    pageTitle.show('');
    router.events.subscribe((event) => this.keepPlace(event));
  }

  /**
   * A new page opens at its top. Back and Forward return to where the reader was, which only exists
   * once the page has read and drawn its content, so the browser cannot do this on its own.
   */
  private keepPlace(event: Event): void {
    if (event instanceof NavigationStart) {
      this.returning?.destroy();
      // Not before the reader first leaves a page, so a reload still keeps its place.
      if (event.id > 1) this.scroller.setHistoryScrollRestoration('manual');
      return;
    }
    if (!(event instanceof Scroll) || event.routerEvent.id === 1) return;
    const {position} = event;
    if (!position) {
      this.scroller.scrollToPosition([0, 0]);
      return;
    }
    const {activePage} = this;
    this.returning = effect((onCleanup) => {
      if (activePage?.contentReady?.() === false) return;
      const drawn = afterNextRender(() => {
        this.scroller.scrollToPosition(position);
        // Once only. A page that reads its content again later stays where the reader has moved to.
        this.returning?.destroy();
      }, {injector: this.injector});
      onCleanup(() => drawn.destroy());
    }, {injector: this.injector});
  }
}
