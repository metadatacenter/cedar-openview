import {commands} from 'vitest/browser';
import type {CedarEmbeddableFieldConfig, CeeConfig as CeeReadConfig} from 'cedar-embeddable-editor';
import type {CeeConfigService} from '../services/cee-config.service';
import type {TemplateElementComponent} from '../modules/resources/pages/template-element/template-element.component';
import type {TemplateFieldComponent} from '../modules/resources/pages/template-field/template-field.component';
import type {TemplateInstanceComponent} from '../modules/resources/pages/template-instance/template-instance.component';
import type {TemplateComponent} from '../modules/resources/pages/template/template.component';
// The preview dialog declares its configurations with CEE's own types, so the compiler rejects an
// unread key where it is written. Importing the dialog brings it into the test build's type check.
import type {ArtifactPreviewComponent} from '../modules/resources/components/artifact-preview/artifact-preview.component';
import ceeConfigFile from './cee-config.json';
import appConfigFile from './appConfig.json';

// A configuration key that nothing reads costs nothing at runtime and misleads everyone who reads the
// file, so every key OpenView writes must have a reader. The editor and the field element read the
// keys their published types declare, and CEE's own `cee-public-api.spec.ts` holds those types to the
// keys its source reads. OpenView's own configuration is read by OpenView's source, which is searched
// as text.

/** `Written`, with the type of each key that `Read` does not declare replaced by a message naming it. */
type ReadKeysOnly<Read, Written> = {
  [K in keyof Written]: K extends keyof Read ? Written[K] : `${K & string} is not read`;
};

/**
 * Compiles only when every key of `Written` is declared by `Read`. Otherwise `Written` breaks its own
 * constraint, and the compiler's message identifies each unread key.
 */
function assertAllRead<Read, Written extends ReadKeysOnly<Read, Written>>(): void {}

describe('The configuration OpenView gives the editor', () => {
  // These checks run in the compiler: a key the editor does not read fails the test build.
  it('declares only keys the editor reads', () => {
    assertAllRead<CeeReadConfig, typeof ceeConfigFile>();
    assertAllRead<CeeReadConfig, CeeConfigService['value']>();
    assertAllRead<CeeReadConfig, TemplateComponent['cfg']>();
    assertAllRead<CeeReadConfig, TemplateInstanceComponent['cfg']>();
    assertAllRead<CeeReadConfig, TemplateElementComponent['cfg']>();
  });

  it('gives the field element only keys the field element reads', () => {
    assertAllRead<CedarEmbeddableFieldConfig, TemplateFieldComponent['cfg']>();
  });

  it('rejects a key the reader does not declare', () => {
    // @ts-expect-error The field element does not read the download menu setting.
    assertAllRead<CedarEmbeddableFieldConfig, {readOnlyMode: boolean; showDownloadMenu: boolean}>();
    // @ts-expect-error The editor declares no key of this name.
    assertAllRead<CeeReadConfig, {readOnlyMode: boolean; extAuthBaseUrl: string}>();
  });
});

/** A path relative to the project root, with `.` and `..` segments resolved. */
function resolvePath(fromFile: string, specifier: string): string {
  const parts = fromFile.split('/').slice(0, -1);
  for (const segment of specifier.split('/')) {
    if (segment === '..') parts.pop();
    else if (segment !== '.') parts.push(segment);
  }
  return parts.join('/');
}

async function readIfPresent(path: string): Promise<string | null> {
  try {
    return await commands.readFile(path);
  } catch {
    return null;
  }
}

/**
 * Every source file and component template the application bundle is built from, keyed by path.
 *
 * The walk starts at the build's entry point and follows relative imports and template URLs, so a
 * file joins the search exactly when the application can execute it. Package imports are left out,
 * because no package reads OpenView's configuration.
 */
async function applicationSources(entry: string): Promise<Map<string, string>> {
  const sources = new Map<string, string>();
  const pending = [entry];
  while (pending.length > 0) {
    const path = pending.pop()!;
    if (sources.has(path)) continue;
    const text = await commands.readFile(path);
    sources.set(path, text);
    if (!path.endsWith('.ts')) continue;
    for (const [, specifier] of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const base = resolvePath(path, specifier);
      for (const candidate of [base, `${base}.ts`, `${base}/index.ts`]) {
        if (!/\.(ts|json)$/.test(candidate) || sources.has(candidate)) continue;
        if ((await readIfPresent(candidate)) !== null) {
          pending.push(candidate);
          break;
        }
      }
    }
    for (const [, template] of text.matchAll(/templateUrl:\s*['"]([^'"]+)['"]/g)) {
      pending.push(resolvePath(path, template));
    }
  }
  return sources;
}

/** Removes block comments and whole-line comments, so a key named only in prose is not counted as read. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

/**
 * The keys that no source reads.
 *
 * A read is a property access, `.key` or `['key']`, that is not the target of an assignment. The files
 * that declare the keys are left out of the search.
 */
function unreadKeys(keys: string[], sources: Map<string, string>, declaringFiles: string[]): string[] {
  const texts = [...sources]
    .filter(([path]) => !declaringFiles.includes(path))
    .map(([, text]) => withoutComments(text));
  return keys.filter((key) => {
    const read = new RegExp(String.raw`(?:\.${key}\b|\[\s*['"]${key}['"]\s*\])(?!\s*=(?!=))`);
    return !texts.some((text) => read.test(text));
  });
}

/** The top-level keys of the object literal a TypeScript file exports as `name`. */
function exportedObjectKeys(text: string, name: string): string[] {
  const start = text.indexOf(`export const ${name} = {`);
  if (start < 0) throw new Error(`No exported object named ${name}`);
  const body = withoutComments(text.slice(start + `export const ${name} = {`.length));
  const keys: string[] = [];
  let depth = 0;
  for (const match of body.matchAll(/[{}]|(?:^|[,\n])\s*([A-Za-z_$][\w$]*)\s*:/g)) {
    if (match[0] === '{') depth++;
    else if (match[0] === '}') {
      if (depth-- === 0) break;
    } else if (depth === 0) keys.push(match[1]);
  }
  return keys;
}

interface BuildOptions {
  browser: string;
}

interface BuildConfiguration {
  fileReplacements?: Array<{replace: string; with: string}>;
}

interface WorkspaceConfiguration {
  projects: Record<string, {
    architect: {build: {options: BuildOptions; configurations: Record<string, BuildConfiguration>}};
  }>;
}

describe("OpenView's own configuration", () => {
  const environmentFile = 'src/environments/environment.ts';
  let build: WorkspaceConfiguration['projects'][string]['architect']['build'];
  let sources: Map<string, string>;

  beforeAll(async () => {
    const workspace = JSON.parse(await commands.readFile('angular.json')) as WorkspaceConfiguration;
    build = workspace.projects['cedar-openview'].architect.build;
    sources = await applicationSources(build.options.browser);
  });

  it('finds the configuration files in the application it searches', () => {
    expect(sources.has(environmentFile)).toBe(true);
    expect(sources.has('src/app/config/appConfig.json')).toBe(true);
  });

  // A build configuration can replace the environment file with one of its own, so each replacement's
  // keys must be read as well.
  it('reads every key an environment file declares', async () => {
    const files = [environmentFile, ...Object.values(build.configurations)
      .flatMap(({fileReplacements = []}) => fileReplacements)
      .filter(({replace}) => replace === environmentFile)
      .map((replacement) => replacement.with)];
    expect(files.length).toBeGreaterThan(1);
    for (const file of files) {
      const keys = exportedObjectKeys(await commands.readFile(file), 'environment');
      expect(keys.length, file).toBeGreaterThan(0);
      expect(unreadKeys(keys, sources, files), file).toEqual([]);
    }
  });

  it('reads every key the application configuration declares', () => {
    expect(unreadKeys(Object.keys(appConfigFile), sources, [])).toEqual([]);
  });

  it('reports a key that no source reads', () => {
    const keys = [...Object.keys(appConfigFile), 'notReadAnywhere'];
    expect(unreadKeys(keys, sources, [])).toEqual(['notReadAnywhere']);
  });
});
