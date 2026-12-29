import {Injectable} from '@angular/core';
import {normalizeLanguage, SUPPORTED_LANGUAGES} from '../i18n/bundled-translate-loader';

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
    if (typeof navigator !== 'undefined') {
      const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
      for (const candidate of candidates) {
        const base = (candidate ?? '').trim().toLowerCase().split(/[-_]/)[0];
        if ((SUPPORTED_LANGUAGES as readonly string[]).includes(base)) return base;
      }
    }
    return 'en';
  }
}
