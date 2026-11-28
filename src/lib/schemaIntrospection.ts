/* eslint-disable @typescript-eslint/no-explicit-any */
// Server-only: builds the Salesforce-style object catalog for /platform/schema
// by introspecting every registered Mongoose model. Nothing is hand-maintained
// except KEY_REFS (string fields that store another object's key).
import * as AllModels from '@/lib/models';
import { tenantPlugin } from '@/lib/tenantPlugin';
import {
  labelize, type FieldInfo, type IndexInfo, type ObjectInfo, type RelationInfo,
} from '@/lib/schemaCatalog';

/**
 * String fields that point at a config object by key instead of by ObjectId.
 * Mongoose can't see these, so they're declared here. Keep in sync with the routes.
 */
const KEY_REFS: Record<string, { target: string; key: string }> = {
  'Order.eventType':           { target: 'EventTypeConfig', key: 'key' },
  'Event.eventType':           { target: 'EventTypeConfig', key: 'key' },
  'FlowTemplate.eventTypeKey': { target: 'EventTypeConfig', key: 'key' },
  'Order.status':              { target: 'OrderStatusConfig', key: 'name' },
  'Order.travelRegion':        { target: 'TravelRegionConfig', key: 'label' },
  'Client.customerType':       { target: 'CustomerTypeConfig', key: 'key' },
};

/** ObjectId fields whose target object is named by another field. */
const POLYMORPHIC: Record<string, string> = {
  'Activity.entityId': 'entityType',
};

const SYSTEM_PATHS = new Set(['tenantId', 'createdAt', 'updatedAt']);

function refName(ref: any): string | undefined {
  if (!ref) return undefined;
  if (typeof ref === 'string') return ref;
  if (typeof ref === 'function' && ref.modelName) return ref.modelName;
  return undefined;
}

function num(v: any): number | undefined {
  const n = Array.isArray(v) ? v[0] : v;
  return typeof n === 'number' ? n : undefined;
}

function fmtDefault(d: any): string | undefined {
  if (d === undefined) return undefined;
  if (typeof d === 'function') return d === Date.now ? 'now' : '(computed)';
  if (d === null) return 'null';
  if (typeof d === 'string') return d === '' ? '""' : d;
  try {
    const s = JSON.stringify(d);
    return s.length > 60 ? `${s.slice(0, 57)}…` : s;
  } catch {
    return '(object)';
  }
}

function baseField(path: string, depth: number, st: any): FieldInfo {
  const o = st.options ?? {};
  const name = path.split(/\.|\[\]\./).filter(Boolean).pop() ?? path;
  const modifiers = ['trim', 'lowercase', 'uppercase'].filter(k => o[k]);
  return {
    path,
    name,
    label: labelize(name.replace(/\[\]$/, '')),
    depth,
    type: st.instance,
    isArray: false,
    required: !!st.isRequired,
    unique: !!o.unique,
    indexed: !!(o.index || o.unique || o.sparse || o.expires),
    validated: !!o.validate,
    hidden: o.select === false,
    default: fmtDefault(o.default),
    min: num(o.min),
    max: num(o.max),
    maxLength: num(o.maxlength ?? o.maxLength),
    enum: st.enumValues?.length ? [...st.enumValues] : undefined,
    modifiers: modifiers.length ? modifiers : undefined,
  };
}

/**
 * Flattens a schema into rows. Sub-document children get `parent[].child`
 * (arrays) or `parent.child` (single nested) paths and a deeper `depth`.
 */
function describeSchema(schema: any, prefix: string, depth: number, out: FieldInfo[]) {
  const groups = new Set<string>();
  const rows: FieldInfo[] = [];
  const system: FieldInfo[] = [];

  schema.eachPath((rawPath: string, st: any) => {
    if (rawPath === '__v' || rawPath.endsWith('.$*')) return;
    if (prefix && rawPath === '_id') return; // sub-document _id is noise
    const segs = rawPath.split('.');

    // Synthesize a row for each plain nested object (`billingAddress`).
    for (let i = 1; i < segs.length; i++) {
      const g = segs.slice(0, i).join('.');
      if (groups.has(g)) continue;
      groups.add(g);
      rows.push({
        path: prefix + g, name: segs[i - 1], label: labelize(segs[i - 1]), depth: depth + i - 1,
        type: 'Object', isArray: false, required: false, unique: false, indexed: false, validated: false, hidden: false,
      });
    }

    const path = prefix + rawPath;
    const d = depth + segs.length - 1;
    const f = baseField(path, d, st);
    if (rawPath === '_id') f.type = 'ID';

    if (st.$isMongooseDocumentArray) {
      Object.assign(f, { isArray: true, subRecord: true, itemType: 'SubRecord', type: 'Array' });
      rows.push(f);
      describeSchema(st.schema, `${path}[].`, d + 1, rows);
      return;
    }
    if (st.$isSingleNested) {
      Object.assign(f, { subRecord: true });
      rows.push(f);
      describeSchema(st.schema, `${path}.`, d + 1, rows);
      return;
    }
    if (st.$isMongooseArray) {
      const el = st.$embeddedSchemaType ?? st.caster;
      f.isArray = true;
      f.itemType = el?.instance ?? 'Mixed';
      f.ref = refName(el?.options?.ref);
      if (el?.enumValues?.length) f.enum = [...el.enumValues];
      if (el?.options?.validate) f.validated = true;
    } else {
      f.ref = refName(st.options?.ref);
    }

    if (!prefix && SYSTEM_PATHS.has(rawPath)) {
      f.system = rawPath === 'tenantId';
      system.push(f);
    } else if (rawPath === '_id') {
      rows.unshift(f);
    } else {
      rows.push(f);
    }
  });

  out.push(...rows, ...system);
}

function describeIndexes(schema: any): IndexInfo[] {
  return schema.indexes().map(([fields, opts]: [Record<string, any>, any]) => ({
    fields,
    unique: !!opts?.unique,
    sparse: !!opts?.sparse,
    ttlSeconds: opts?.expireAfterSeconds ?? (typeof opts?.expires === 'number' ? opts.expires : undefined),
    partial: !!opts?.partialFilterExpression,
  }));
}

let cache: ObjectInfo[] | null = null;

/** Every registered model, sorted by name, with fields, indexes and relationships. */
export function getSchemaCatalog(): ObjectInfo[] {
  if (cache) return cache;

  // Every model exported by lib/models.ts (deduped: a model may be exported twice).
  const registered = new Map<string, any>();
  for (const v of Object.values(AllModels) as any[]) {
    if (typeof v === 'function' && v.modelName && v.schema) registered.set(v.modelName, v);
  }

  const objects: ObjectInfo[] = [...registered.values()].map((m: any) => {
    const schema = m.schema;
    const fields: FieldInfo[] = [];
    describeSchema(schema, '', 0, fields);
    const indexes = describeIndexes(schema);

    // Mark fields used by a compound index (paths in indexes have no `[]`).
    const indexedPaths = new Set(indexes.flatMap(i => Object.keys(i.fields)));
    for (const f of fields) {
      if (indexedPaths.has(f.path.replace(/\[\]/g, ''))) f.indexed = true;
      const key = `${m.modelName}.${f.path}`;
      if (KEY_REFS[key]) f.keyRef = KEY_REFS[key];
      if (POLYMORPHIC[key]) f.polymorphicVia = POLYMORPHIC[key];
    }

    const outgoing: RelationInfo[] = [];
    for (const f of fields) {
      const target = f.ref ?? f.keyRef?.target;
      if (!target) continue;
      outgoing.push({
        object: target,
        field: f.path,
        many: f.isArray || f.path.includes('[]'),
        kind: f.ref ? 'lookup' : 'key',
        system: !!f.system,
      });
    }

    return {
      name: m.modelName,
      label: labelize(m.modelName),
      collection: m.collection.collectionName,
      // Tenant-scoped = uses tenantPlugin (queries auto-filtered by tenant).
      scope: schema.plugins?.some((p: any) => p.fn === tenantPlugin) ? 'tenant' : 'platform',
      timestamps: !!schema.options?.timestamps,
      fields,
      indexes,
      outgoing,
      incoming: [],
    } satisfies ObjectInfo;
  });

  // Second pass: invert outgoing relations into each target's related lists.
  const byName = new Map(objects.map(o => [o.name, o]));
  for (const o of objects) {
    for (const r of o.outgoing) {
      byName.get(r.object)?.incoming.push({ ...r, object: o.name });
    }
  }

  objects.sort((a, b) => a.name.localeCompare(b.name));
  cache = objects;
  return objects;
}
