// Shared (client-safe) types + formatting for the platform schema explorer.
// The catalog itself is built server-side in lib/schemaIntrospection.ts.

export type ObjectScope = 'tenant' | 'platform';

export interface FieldInfo {
  /** Full API path, e.g. `lineGroups[].items[].product` or `billingAddress.city`. */
  path: string;
  /** Last path segment. */
  name: string;
  label: string;
  /** Nesting level (0 = top-level field). */
  depth: number;
  /** Mongoose type: String, Number, Date, Boolean, ObjectId, Mixed, Map, Embedded, Array, ID… */
  type: string;
  isArray: boolean;
  /** Element type for arrays (String, ObjectId, SubRecord…). */
  itemType?: string;
  /** True for sub-document fields (embedded child records). */
  subRecord?: boolean;
  ref?: string;
  /** String field that stores another object's key (not a real ObjectId ref). */
  keyRef?: { target: string; key: string };
  /** ObjectId whose target object depends on another field. */
  polymorphicVia?: string;
  enum?: string[];
  required: boolean;
  unique: boolean;
  indexed: boolean;
  validated: boolean;
  hidden: boolean;
  /** Set when the field was added by the platform itself (tenantId). */
  system?: boolean;
  default?: string;
  min?: number;
  max?: number;
  maxLength?: number;
  modifiers?: string[];
}

export interface IndexInfo {
  fields: Record<string, number | string>;
  unique: boolean;
  sparse: boolean;
  ttlSeconds?: number;
  partial: boolean;
}

export type RelationKind = 'lookup' | 'key';

export interface RelationInfo {
  /** The other object. */
  object: string;
  field: string;
  many: boolean;
  kind: RelationKind;
  /** tenantId → Tenant: present on every tenant-scoped object. */
  system: boolean;
}

export interface ObjectInfo {
  name: string;
  label: string;
  collection: string;
  scope: ObjectScope;
  timestamps: boolean;
  fields: FieldInfo[];
  indexes: IndexInfo[];
  outgoing: RelationInfo[];
  incoming: RelationInfo[];
  count?: number;
}

/** `clientPhone` → `Client Phone`, `ice` → `Ice`, `vatRate` → `Vat Rate`. */
export function labelize(name: string): string {
  if (name === '_id') return 'Record ID';
  const words = name
    .replace(/^_+/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Salesforce-style data type label: `Lookup(Client)`, `Picklist (3)`, `Array<String>`… */
export function displayType(f: FieldInfo): string {
  if (f.type === 'ID') return 'Record ID';
  if (f.ref) return f.isArray ? `Lookup[](${f.ref})` : `Lookup(${f.ref})`;
  if (f.polymorphicVia) return `Polymorphic ID (via ${f.polymorphicVia})`;
  if (f.keyRef) return `Key reference(${f.keyRef.target}.${f.keyRef.key})`;
  if (f.subRecord) return f.isArray ? 'Sub-records[]' : 'Sub-record';
  const base = f.isArray ? `Array<${f.itemType ?? 'Mixed'}>` : f.type;
  if (f.enum?.length) return `${f.isArray ? 'Multi-picklist' : 'Picklist'} (${f.enum.length})`;
  if (f.type === 'Date') return 'Date/Time';
  if (f.type === 'Boolean') return 'Checkbox';
  if (f.type === 'Mixed') return 'JSON (any)';
  return base;
}
