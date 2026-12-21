import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { MODULE_REGISTRY } from '@/lib/modules';

const secret = new TextEncoder().encode(process.env.JWT_SECRET);
const PUBLIC = ['/login', '/license-expired', '/reset-password'];
const PUBLIC_API = ['/api/auth/login', '/api/auth/password-reset','/api/auth/logout', '/api/auth/mfa/verify', '/api/settings/modules/state', '/api/logs/client', '/api/cron/',
  // Secret-token iCal subscription feed (Google Calendar etc. poll it without a cookie).
  '/api/calendar/feed/'];
const PLATFORM_PUBLIC = ['/platform/login', '/api/platform/auth/login', '/api/platform/auth/logout', '/api/platform/auth/mfa/verify'];

async function getEnabledModuleIds(request: NextRequest, tenantId: string): Promise<string[] | null> {
  try {
    const origin = request.nextUrl.origin;
    // Module state is per tenant: forward the session cookie, and key the
    // cache by tenant so one tenant's modules are never served to another.
    const res = await fetch(`${origin}/api/settings/modules/state?t=${encodeURIComponent(tenantId)}`, {
      headers: { cookie: request.headers.get('cookie') ?? '' },
      // No HTTP/data cache: hosted Next.js may persist it and serve stale module
      // state after a plan change. The route itself is cheap (in-memory cache in
      // lib/license.ts, cleared whenever a plan/tenant/toggle changes).
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.enabledModuleIds ?? null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // ── Platform (SaaS operator) console — separate session cookie ─────────────
  if (pathname.startsWith('/platform') || pathname.startsWith('/api/platform')) {
    if (PLATFORM_PUBLIC.includes(pathname)) return NextResponse.next();
    const ptoken = request.cookies.get('cq_platform_token')?.value;
    try {
      if (!ptoken) throw new Error('no token');
      const { payload } = await jwtVerify(ptoken, secret);
      if (payload.platform !== true || payload.mfaPending) throw new Error('not platform');
      return NextResponse.next();
    } catch {
      if (pathname.startsWith('/api/')) {
        return new NextResponse(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
      }
      const url = request.nextUrl.clone();
      url.pathname = '/platform/login';
      url.search = '';
      return NextResponse.redirect(url);
    }
  }

  if (PUBLIC.includes(pathname) || PUBLIC_API.some(p => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const token = request.cookies.get('cq_token')?.value;
  if (!token) return redirectToLogin(request);

  try {
    const { payload } = await jwtVerify(token, secret);
    // Sessions must belong to a tenant (older pre-multi-tenant tokens and
    // platform tokens are rejected → re-login).
    if (!payload.tenantId || payload.platform || payload.mfaPending) return redirectToLogin(request);
    // License expiry is embedded in the token; suspension is enforced per
    // request by withTenant/getAuth (DB-backed, cached ~60s).
    if (typeof payload.licenseExpiresAt === 'number' && payload.licenseExpiresAt < Date.now()) {
      return licenseBlocked(request);
    }
    const permissions = (payload.permissions ?? {}) as Record<string, boolean>;
    const method = request.method;
    const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

    // ── Page-level guards ────────────────────────────────────────────────────
    if (
      pathname.startsWith('/settings/users') ||
      pathname.startsWith('/settings/roles') ||
      pathname.startsWith('/settings/permissions') ||
      pathname.startsWith('/settings/modules') ||
      pathname.startsWith('/settings/company') ||
      pathname.startsWith('/settings/document-layout') ||
      pathname.startsWith('/admin') ||
      pathname.startsWith('/api/admin')
    ) {
      if (!permissions.manage_users) return forbidden(request);
    }

    if (pathname.startsWith('/settings/catalog')) {
      if (!permissions.manage_catalog) return forbidden(request);
    }

    if (
      pathname.startsWith('/settings/event-types') ||
      pathname.startsWith('/settings/travel-regions') ||
      pathname.startsWith('/settings/staff-roles')
    ) {
      if (!permissions.manage_event_types) return forbidden(request);
    }

    if (pathname.startsWith('/settings/data-management')) {
      if (!permissions.manage_data) return forbidden(request);
    }

    if (pathname.startsWith('/settings/order-statuses')) {
      if (!permissions.manage_order_statuses) return forbidden(request);
    }

    // Order-management landing page sits under its own namespace so the strict
    // view_orders check on /orders/* doesn't lock out users who only have
    // sibling perms (view_invoices, view_calendar, etc.). Admit anyone with any
    // of the module's declared permissions.
    if (pathname.startsWith('/order-management')) {
      if (!permissions.view_orders
          && !permissions.view_customers
          && !permissions.view_invoices
          && !permissions.view_calendar
          && !permissions.update_flow_status
          && !permissions.manage_event_materials
          && !permissions.check_event_materials) {
        return forbidden(request);
      }
    }

    if (pathname.startsWith('/orders') || pathname.startsWith('/calculator')) {
      if (!permissions.view_orders) return forbidden(request);
    }

    if (pathname.startsWith('/orders/new')) {
      if (!permissions.create_orders) return forbidden(request);
    }

    if (pathname.startsWith('/invoices') || pathname.startsWith('/api/invoices')) {
      if (!permissions.view_invoices) return forbidden(request);
    }

    if (pathname.startsWith('/customers')) {
      if (!permissions.view_customers) return forbidden(request);
    }

    if (pathname.startsWith('/customers/new')) {
      if (!permissions.edit_customers) return forbidden(request);
    }

    if (pathname.startsWith('/settings/customer-types')) {
      if (!permissions.manage_customer_types) return forbidden(request);
    }

    if (pathname.startsWith('/settings/flow-templates')) {
      if (!permissions.manage_flow_templates) return forbidden(request);
    }

    if (pathname.startsWith('/settings/material-templates')) {
      if (!permissions.manage_event_materials) return forbidden(request);
    }

    if (pathname.startsWith('/settings/whatsapp') || pathname.startsWith('/settings/email')) {
      if (!permissions.manage_integrations) return forbidden(request);
    }

    if (pathname.startsWith('/calendar') || pathname.startsWith('/api/calendar')) {
      if (!permissions.view_calendar) return forbidden(request);
    }

    // ── API mutation guards ──────────────────────────────────────────────────
    if (pathname.startsWith('/api/') && isMutating) {
      // WhatsApp send endpoints (under /api/orders and /api/quotes) — require
      // edit_orders and bypass the create_* guards below.
      // Same for the email send endpoints (/send-email).
      const isSendWhatsapp = /\/send-(whatsapp|email)$/.test(pathname);
      if (isSendWhatsapp && !permissions.edit_orders) return forbidden(request);

      if (pathname.startsWith('/api/orders') && !isSendWhatsapp) {
        if (/^\/api\/orders\/[^/]+\/materials$/.test(pathname)) {
          // Event materials: admin manages the list (PUT), checkers mark received (PATCH)
          if (method === 'PUT'    && !permissions.manage_event_materials) return forbidden(request);
          if (method === 'PATCH'  && !permissions.check_event_materials)  return forbidden(request);
          if (method === 'POST'   && !permissions.manage_event_materials) return forbidden(request);
          if (method === 'DELETE' && !permissions.manage_event_materials) return forbidden(request);
        } else {
          if (method === 'POST'   && !permissions.create_orders) return forbidden(request);
          if (method === 'DELETE' && !permissions.delete_orders) return forbidden(request);
          if (method === 'PATCH') {
            if (/^\/api\/orders\/[^/]+\/event-flow$/.test(pathname)) {
              if (!permissions.update_flow_status) return forbidden(request);
            } else if (!permissions.edit_orders) {
              return forbidden(request);
            }
          }
        }
      }

      if (pathname.startsWith('/api/material-templates') && !permissions.manage_event_materials) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/invoices') && !isSendWhatsapp) {
        if (/^[/]api[/]invoices[/][^/]+[/]credit-note$/.test(pathname)) {
          if (!permissions.issue_credit_notes) return forbidden(request);
        } else if (method === 'POST') {
          if (!permissions.issue_invoices) return forbidden(request);
        } else {
          return forbidden(request); // invoices are immutable: no PUT/PATCH/DELETE
        }
      }

      if (pathname.startsWith('/api/quotes') && !isSendWhatsapp) {
        if (method === 'POST'   && !permissions.create_quotes) return forbidden(request);
        if (method === 'DELETE' && !permissions.delete_quotes) return forbidden(request);
      }

      if ((pathname.startsWith('/api/settings/whatsapp') || pathname.startsWith('/api/settings/email')) && !permissions.manage_integrations) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/settings/order-statuses') && !permissions.manage_order_statuses) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/categories') && !permissions.manage_catalog) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/products') && !permissions.manage_catalog) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/event-type-configs') && !permissions.manage_event_types) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/clients')) {
        if (method === 'POST'   && !permissions.edit_customers)   return forbidden(request);
        if (method === 'PATCH'  && !permissions.edit_customers)   return forbidden(request);
        if (method === 'DELETE' && !permissions.delete_customers) return forbidden(request);
      }

      if (pathname.startsWith('/api/settings/customer-types') && !permissions.manage_customer_types) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/settings/flow-templates') && !permissions.manage_flow_templates) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/inventory') && !permissions.view_inventory) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/inventory/warehouses')) {
        if (method === 'POST'   && !permissions.edit_warehouses)   return forbidden(request);
        if (method === 'PATCH'  && !permissions.edit_warehouses)   return forbidden(request);
        if (method === 'DELETE' && !permissions.delete_warehouses) return forbidden(request);
      }

      if (pathname.startsWith('/api/tasks')) {
        if (method === 'POST'   && !permissions.create_tasks) return forbidden(request);
        if (method === 'DELETE' && !permissions.delete_tasks) return forbidden(request);
        if (method === 'PATCH'  && !permissions.view_tasks)   return forbidden(request);
      }

      if (pathname.startsWith('/api/settings/modules') && !permissions.manage_users) {
        return forbidden(request);
      }

      if (pathname.startsWith('/api/laundry')) {
        if (!permissions.view_laundry) return forbidden(request);
        if (isMutating && !permissions.manage_laundry) return forbidden(request);
      }

      if (pathname.startsWith('/api/kitchen')) {
        if (!permissions.view_kitchen) return forbidden(request);
        if (!permissions.manage_kitchen) return forbidden(request);
      }
    }

    // ── Inventory page guard ─────────────────────────────────────────────────
    if (pathname.startsWith('/inventory')) {
      if (!permissions.view_inventory) return forbidden(request);
    }

    // ── Tasks page guard ─────────────────────────────────────────────────────
    if (pathname.startsWith('/tasks')) {
      if (!permissions.view_tasks) return forbidden(request);
    }

    // ── Laundry page guard ───────────────────────────────────────────────────
    if (pathname.startsWith('/laundry')) {
      if (!permissions.view_laundry) return forbidden(request);
    }

    // ── Kitchen page guard ───────────────────────────────────────────────────
    if (pathname.startsWith('/kitchen')) {
      if (!permissions.view_kitchen) return forbidden(request);
    }

    // ── Activities page & API guard ──────────────────────────────────────────
    if (pathname.startsWith('/activities') || pathname.startsWith('/api/activities')) {
      if (!permissions.view_activities) return forbidden(request);
    }

    // ── Support cases page & API guard ───────────────────────────────────────
    // Fine-grained checks (create vs. own/all cases) happen in the handlers.
    if (pathname.startsWith('/support') || pathname.startsWith('/api/cases')) {
      if (!permissions.create_cases && !permissions.view_all_cases) return forbidden(request);
    }

    // ── Module-level guards ──────────────────────────────────────────────────
    // Live state first; if that lookup fails (e.g. the server can't reach its own
    // URL), fall back to the modules recorded in the session at login rather
    // than letting every module through. APIs are also enforced in withTenant.
    const enabledModuleIds = (await getEnabledModuleIds(request, String(payload.tenantId)))
      ?? (Array.isArray(payload.modules) ? (payload.modules as string[]) : null);
    if (enabledModuleIds) {
      for (const mod of MODULE_REGISTRY) {
        if (mod.builtIn || enabledModuleIds.includes(mod.id)) continue;
        const blocked =
          mod.routes.some(r => pathname.startsWith(r)) ||
          mod.apiPrefixes.some(r => pathname.startsWith(r));
        if (blocked) return forbidden(request);
      }
    }

    // Forward the verified identity to route handlers via *request* headers.
    // Strip any inbound x-user-* headers first so a client cannot spoof them;
    // routes additionally re-verify the JWT (see lib/requireAuth.ts).
    const requestHeaders = new Headers(request.headers);
    requestHeaders.delete('x-user-id');
    requestHeaders.delete('x-user-role');
    requestHeaders.delete('x-user-permissions');
    requestHeaders.set('x-user-id', String(payload.id));
    requestHeaders.set('x-user-role', String(payload.role));
    requestHeaders.set('x-user-permissions', JSON.stringify(permissions));
    return NextResponse.next({ request: { headers: requestHeaders } });
  } catch {
    return redirectToLogin(request);
  }
}

function redirectToLogin(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.searchParams.set('from', request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

function licenseBlocked(request: NextRequest): NextResponse {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return new NextResponse(JSON.stringify({ error: 'license_inactive', reason: 'expired' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const url = request.nextUrl.clone();
  url.pathname = '/license-expired';
  url.search = '';
  return NextResponse.redirect(url);
}

function forbidden(request: NextRequest): NextResponse {
  if (request && !request.nextUrl.pathname.startsWith('/api/')) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }
  return new NextResponse(JSON.stringify({ error: 'Forbidden' }), {
    status: 403,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const config = {
  // icon.svg files (app + platform) are favicons and must load on login pages.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon\\.svg|platform/icon\\.svg).*)'],
};
