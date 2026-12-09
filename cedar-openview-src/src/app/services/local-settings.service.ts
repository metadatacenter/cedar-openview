import {Injectable} from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class LocalSettingsService {

  private static LANGUAGE: string = 'language';

  constructor() {
  }

  public getLanguage(): string {
    return localStorage.getItem(LocalSettingsService.LANGUAGE) ?? 'en';
  }
}
