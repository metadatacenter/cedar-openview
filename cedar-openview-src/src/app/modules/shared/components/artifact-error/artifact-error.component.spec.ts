import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {provideTranslateLoader, provideTranslateService, TranslatePipe, TranslateService} from '@ngx-translate/core';
import {vi} from 'vitest';
import {BundledTranslateLoader} from '../../../../i18n/bundled-translate-loader';
import {MaterialModule} from '../../../material-module';
import {CedarIconDirective} from '../../directives/cedar-icon.directive';
import {ArtifactErrorComponent} from './artifact-error.component';

describe('ArtifactErrorComponent', () => {
  const show = (inputs: Record<string, unknown>, language = 'en') => {
    TestBed.configureTestingModule({
      imports: [MaterialModule, TranslatePipe, CedarIconDirective],
      declarations: [ArtifactErrorComponent],
      providers: [provideTranslateService({loader: provideTranslateLoader(BundledTranslateLoader)})],
    });
    TestBed.inject(TranslateService).use(language);
    const fixture = TestBed.createComponent(ArtifactErrorComponent);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      title: host.querySelector('h1')!.textContent,
      text: host.textContent!.replace(/\s+/g, ' '),
      signIn: host.querySelector<HTMLAnchorElement>('a.sign-in'),
      tryAgain: host.querySelector<HTMLButtonElement>('button.try-again'),
    };
  };
  const cedarLink = 'https://designer.metadatacenter.org/fields/edit/1';

  it.each([401, 403])('says that %i is something not public, and offers to sign in to it', (status) => {
    const {title, signIn, tryAgain, text} = show({kind: 'field', status, cedarLink});
    expect(title).toBe('This field is not public');
    expect(signIn!.href).toBe(cedarLink);
    expect(tryAgain).toBeNull();
    expect(text).not.toContain(String(status));
  });

  it.each([404, 400])('says that %i is something not found, with nothing to press', (status) => {
    const {title, signIn, tryAgain} = show({kind: 'folder', status, cedarLink});
    expect(title).toBe('This folder was not found');
    expect(signIn).toBeNull();
    expect(tryAgain).toBeNull();
  });

  it('offers to try again when the server failed, and gives its code', () => {
    const {fixture, title, tryAgain, text} = show({kind: 'template', status: 503, cedarLink});
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    expect(title).toBe('This template could not be loaded');
    expect(text).toContain('Error code: 503');
    tryAgain!.click();
    expect(retry).toHaveBeenCalledOnce();
  });

  it.each([0, 200])('gives no error code for status %i', (status) => {
    const {text, tryAgain} = show({kind: 'template', status});
    expect(text).not.toContain('Error code');
    expect(tryAgain).not.toBeNull();
  });

  it('says that an artifact the editor refused cannot be shown', () => {
    const {title, signIn, tryAgain} = show({kind: 'element', unreadable: true});
    expect(title).toBe('This element cannot be shown');
    expect(signIn).toBeNull();
    expect(tryAgain).toBeNull();
  });

  it('puts metadata whose template is not public down to the template', () => {
    const closed = show({kind: 'instance', status: 401, instanceTemplateError: true, cedarLink});
    expect(closed.title).toBe('This metadata cannot be shown');
    expect(closed.text).toContain('the template it was filled in with is not');
    expect(closed.signIn).not.toBeNull();
  });

  it('is worded in the reader\'s language throughout, the page\'s title included', () => {
    const {title, signIn} = show({kind: 'template', status: 401, cedarLink}, 'hu');
    expect(title).toBe('Ez a sablon nem nyilvános');
    expect(signIn!.textContent).toBe('Bejelentkezés a CEDAR-ba');
    expect(TestBed.inject(Title).getTitle()).toBe('Ez a sablon nem nyilvános – CEDAR OpenView');
  });

  it('says that an address leads nowhere', () => {
    expect(show({kind: 'page'}).title).toBe('Page not found');
  });
});
