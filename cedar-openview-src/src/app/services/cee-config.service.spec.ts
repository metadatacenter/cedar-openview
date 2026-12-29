import {TestBed} from '@angular/core/testing';
import {CeeConfig, CeeConfigService, resolveCedarDomain} from './cee-config.service';
import {environment} from '../../environments/environment';

describe('resolveCedarDomain', () => {
  it('resolves CEE service URLs against the deployment domain without mutating the loaded config', () => {
    const config: CeeConfig = {
      showTemplateDescription: false,
      showDownloadMenu: true,
      terminologyBaseUrl: 'https://terminology.{{cedarDomain}}/',
      fallbackLanguage: 'en',
      bridgeBaseUrl: 'https://bridge.{{cedarDomain}}/',
      readOnlyMode: true
    };

    const resolved = resolveCedarDomain(config, 'example.org');

    expect(resolved.terminologyBaseUrl).toBe('https://terminology.example.org/');
    expect(resolved.bridgeBaseUrl).toBe('https://bridge.example.org/');
    expect(config.terminologyBaseUrl).toBe('https://terminology.{{cedarDomain}}/');
    expect(config.bridgeBaseUrl).toBe('https://bridge.{{cedarDomain}}/');
  });
});

describe('CeeConfigService', () => {
  afterEach(() => vi.restoreAllMocks());

  it("gives the editor service URLs on the build's own domain", () => {
    const {value} = TestBed.inject(CeeConfigService);

    expect(value.terminologyBaseUrl).toBe(`https://terminology.${environment.cedarDomain}/`);
    expect(value.bridgeBaseUrl).toBe(`https://bridge.${environment.cedarDomain}/`);
  });

  it("gives the editor the page's language", () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key) => key === 'language' ? 'hu' : null);

    expect(TestBed.inject(CeeConfigService).value.defaultLanguage).toBe('hu');
  });

  it('gives the editor English when the reader has chosen no language', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);

    expect(TestBed.inject(CeeConfigService).value.defaultLanguage).toBe('en');
  });
});
