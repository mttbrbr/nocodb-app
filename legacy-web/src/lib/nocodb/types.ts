export type Version = 'v2' | 'v3';
export type Entity = { id: string; title: string; description?: string };
export type Column = Entity & {
  type: string;
  primary: boolean;
  readOnly: boolean;
  required: boolean;
  options: string[];
  relatedTableId?: string;
  relatedBaseId?: string;
};
export type Row = { id: string | number; fields: Record<string, unknown> };
export type Page = {
  records: Row[];
  hasNext: boolean;
  nextPage?: number;
  nextOffset?: number;
  total?: number;
  page: number;
  pageSize: number;
};
export type TableMeta = Entity & { columns: Column[]; apiVersion?: Version };
export type Query = {
  page: number;
  pageSize: number;
  offset?: number;
  where?: string;
  sort?: { field: string; direction: 'asc' | 'desc' }[];
  viewId?: string;
};
export type Capability = { available: boolean; reason?: string };
export type Capabilities = {
  views: Capability;
  schema: Capability;
  write: Capability;
  relations: Capability;
  attachments: Capability;
};
export type Profile = {
  id: string;
  url: string;
  encryptedToken: string;
  allowHttp: boolean;
  readOnly: boolean;
  timeout: number;
  retries: number;
  apiVersion: string;
  detectedVersion?: string | null;
  baseId: string;
};
