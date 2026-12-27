import {Injectable} from '@angular/core';
import {normalizeLanguage} from '../i18n/bundled-translate-loader';

@Injectable({
  providedIn: 'root'
})
export class LocalSettingsService {

  private static LANGUAGE: string = 'language';

  constructor() {
  }

  public getLanguage(): string {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(LocalSettingsService.LANGUAGE);
    } catch {
      stored = null;
    }
    if (stored) return normalizeLanguage(stored);
    const navLang = typeof navigator !== 'undefined' ? (navigator.languages?.[0] ?? navigator.language) : 'en';
    return normalizeLanguage(navLang);
  }
}
