/** One entry of an open folder, as the OpenView server summarizes it. */
export interface FolderResource {
  '@id': string;
  resourceType: 'folder' | 'field' | 'element' | 'template' | 'instance' | 'value-constraint';
  'schema:name': string | null;
  /** The version of a field, element or template; folders and instances carry none. */
  'pav:version'?: string;
  /** The publication status of a field, element or template; folders and instances carry none. */
  'bibo:status'?: 'bibo:draft' | 'bibo:published';
}

/** One folder on the way to an open folder. A server older than this page leaves out its identifier. */
export interface FolderPathSegment {
  '@id'?: string;
  'schema:name': string | null;
}

export class FolderContent {
  /** The folder itself. A server older than this page leaves it out. */
  folder?: {'@id': string; 'schema:name': string | null; 'schema:description'?: string};
  /** The folders from the highest public one to this folder, which comes last. */
  pathInfo: FolderPathSegment[] = [];
  resources: FolderResource[] = [];
  totalCount: number = -1;
}
