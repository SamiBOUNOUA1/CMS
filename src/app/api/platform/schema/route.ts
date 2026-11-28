import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { withPlatformAdmin } from '@/lib/requireAuth';
import { getSchemaCatalog } from '@/lib/schemaIntrospection';

// GET /api/platform/schema — read-only object catalog (fields, indexes, relationships).
// ?counts=1 adds an estimated record count per object, across all tenants.
export const GET = withPlatformAdmin(async (request) => {
  const objects = getSchemaCatalog();
  if (request.nextUrl.searchParams.get('counts') !== '1') {
    return NextResponse.json({ objects });
  }

  await connectDB();
  // Raw driver collection: bypasses tenantPlugin hooks (no tenant context here)
  // and uses collection metadata, so it is cheap.
  const counts = await Promise.all(objects.map(async o => {
    try {
      return await mongoose.connection.collection(o.collection).estimatedDocumentCount();
    } catch {
      return undefined;
    }
  }));
  return NextResponse.json({ objects: objects.map((o, i) => ({ ...o, count: counts[i] })) });
});
