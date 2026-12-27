import {globalAppConfig} from '../../environments/global-app-config';
import {resourcePathId, resourceSelector} from '../resource-address';

/** The kinds of resource OpenView shows, named as the server names them. */
export type ResourceKind = 'folder' | 'template' | 'element' | 'field' | 'instance' | 'value-constraint';

/**
 * Where a signed-in user opens a resource in CEDAR. Workspace shows folders and metadata, and the
 * Template Designer everything a form is made of.
 */
export function cedarLink(kind: ResourceKind, id: string | null): string {
  const {workspaceUrl, designerUrl} = globalAppConfig;
  const address = id ?? '';
  switch (kind) {
    case 'folder':
      return `${workspaceUrl}dashboard?folderId=` +
        encodeURIComponent(resourceSelector(address.includes('/') ? address : 'folders/' + address));
    case 'instance':
      return `${workspaceUrl}instances/edit/${encodeURIComponent(resourcePathId(address))}`;
    default:
      return `${designerUrl}${kind}s/edit/${encodeURIComponent(resourcePathId(address))}`;
  }
}

/** The route that shows a resource in OpenView, one entry a path segment. */
export function openViewRoute(kind: ResourceKind, id: string): string[] {
  const collection = {
    folder: 'folders',
    template: 'templates',
    element: 'template-elements',
    field: 'template-fields',
    instance: 'template-instances',
    'value-constraint': 'value-constraints',
  }[kind];
  return ['/', collection, resourcePathId(id)];
}
