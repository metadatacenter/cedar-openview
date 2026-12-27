import {globalAppConfig} from '../../environments/global-app-config';
import {useDeploymentDomain} from '../resource-address';
import {cedarLink, openViewRoute, ResourceKind} from './cedar-link';

describe('addresses of a resource', () => {
  const uuid = '10000000-0000-4000-8000-000000000001';
  const own = (collection: string) => `https://repo.metadatacenter.org/${collection}/${uuid}`;

  beforeEach(() => {
    globalAppConfig.workspaceUrl = 'https://workspace.metadatacenter.org/';
    globalAppConfig.designerUrl = 'https://designer.metadatacenter.org/';
    useDeploymentDomain('metadatacenter.org');
  });
  afterEach(() => useDeploymentDomain(null));

  it.each<[ResourceKind, string, string]>([
    ['folder', 'folders', `https://workspace.metadatacenter.org/dashboard?folderId=folders%2F${uuid}`],
    ['instance', 'template-instances', `https://workspace.metadatacenter.org/instances/edit/${uuid}`],
    ['template', 'templates', `https://designer.metadatacenter.org/templates/edit/${uuid}`],
    ['element', 'template-elements', `https://designer.metadatacenter.org/elements/edit/${uuid}`],
    ['field', 'template-fields', `https://designer.metadatacenter.org/fields/edit/${uuid}`],
    ['value-constraint', 'value-constraints', `https://designer.metadatacenter.org/value-constraints/edit/${uuid}`],
  ])('opens a %s in the application that shows one', (kind, collection, address) => {
    // The page's address may give the bare identifier or the whole one, and both open the same thing.
    expect(cedarLink(kind, uuid)).toBe(address);
    expect(cedarLink(kind, own(collection))).toBe(address);
    expect(openViewRoute(kind, own(collection))).toEqual(['/', collection, uuid]);
  });

  it('keeps the whole identity of a resource from another deployment', () => {
    const other = `https://repo.example.org/templates/${uuid}`;
    expect(openViewRoute('template', other)).toEqual(['/', 'templates', other]);
    expect(cedarLink('template', other)).toBe(
      `https://designer.metadatacenter.org/templates/edit/${encodeURIComponent(other)}`,
    );
  });
});
