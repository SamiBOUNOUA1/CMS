export const MODULE_REGISTRY = [
  {
    id: 'order_management',
    name: 'Order Management',
    nameFr: 'Gestion des commandes',
    nameAr: 'إدارة الطلبات',
    description: 'Orders, quotes, customers, calendar, and events.',
    descriptionFr: 'Commandes, devis, clients, calendrier et événements.',
    descriptionAr: 'الطلبات وعروض الأسعار والعملاء والتقويم والمناسبات.',
    icon: 'ClipboardList',
    color: '#1a73e8',
    primaryRoute: '/orders',
    landingRoute: '/order-management/home',
    routes: ['/orders', '/calculator', '/customers', '/quotes', '/invoices', '/calendar', '/manager', '/order-management'],
    apiPrefixes: ['/api/orders', '/api/quotes', '/api/invoices', '/api/clients', '/api/calendar', '/api/manager'],
    permissions: [
      'view_orders', 'create_orders', 'edit_orders', 'delete_orders',
      'create_quotes', 'delete_quotes',
      'view_invoices', 'issue_invoices', 'issue_credit_notes',
      'view_customers', 'edit_customers', 'delete_customers',
      'view_calendar', 'update_flow_status',
      'manage_event_materials', 'check_event_materials',
    ],
    subRoutes: [
      { href: '/orders',         label: 'Orders',    labelFr: 'Commandes', labelAr: 'الطلبات',       permission: 'view_orders' },
      { href: '/calculator',     label: 'Calculator', labelFr: 'Calculateur', labelAr: 'الحاسبة',    permission: 'view_orders' },
      { href: '/customers',      label: 'Customers', labelFr: 'Clients', labelAr: 'العملاء',         permission: 'view_customers' },
      { href: '/invoices',       label: 'Invoices',  labelFr: 'Factures', labelAr: 'الفواتير',        permission: 'view_invoices' },
      { href: '/calendar',       label: 'Calendar',  labelFr: 'Calendrier', labelAr: 'التقويم',      permission: 'view_calendar' },
      { href: '/my-calendar',    label: 'Calendar', labelFr: 'Calendrier', labelAr: 'التقويم',       hideIfPermission: 'view_calendar' },
      { href: '/manager/events', label: 'My Events', labelFr: 'Mes événements', labelAr: 'مناسباتي',  anyPermission: ['update_flow_status', 'manage_event_materials', 'check_event_materials'] },
    ],
    builtIn: true,
  },
  {
    id: 'inventory',
    name: 'Inventory',
    nameFr: 'Inventaire',
    nameAr: 'المخزون',
    description: 'Track kitchen equipment, stock levels, and supplier info.',
    descriptionFr: 'Suivi des équipements, niveaux de stock et informations fournisseurs.',
    descriptionAr: 'تتبّع معدات المطبخ ومستويات المخزون ومعلومات الموردين.',
    icon: 'Warehouse',
    color: '#137333',
    primaryRoute: '/inventory',
    landingRoute: '/inventory/home',
    routes: ['/inventory', '/inventory/warehouses'],
    apiPrefixes: ['/api/inventory'],
    permissions: ['view_inventory', 'manage_inventory', 'view_suppliers', 'edit_suppliers', 'delete_suppliers', 'view_warehouses', 'edit_warehouses', 'delete_warehouses'],
    subRoutes: [
      { href: '/inventory',            label: 'Items',      labelFr: 'Articles', labelAr: 'الأصناف',     permission: 'view_inventory' },
      { href: '/inventory/categories', label: 'Categories', labelFr: 'Catégories', labelAr: 'الفئات',   permission: 'manage_inventory' },
      { href: '/inventory/suppliers',  label: 'Suppliers',  labelFr: 'Fournisseurs', labelAr: 'الموردون', permission: 'view_suppliers' },
      { href: '/inventory/warehouses', label: 'Warehouses', labelFr: 'Entrepôts', labelAr: 'المستودعات',    permission: 'view_warehouses' },
    ],
    builtIn: false,
  },
  {
    id: 'tasks',
    name: 'Tasks',
    nameFr: 'Tâches',
    nameAr: 'المهام',
    description: 'Schedule and track follow-up tasks.',
    descriptionFr: 'Planifier et suivre les tâches de suivi.',
    descriptionAr: 'جدولة مهام المتابعة وتتبعها.',
    icon: 'CheckSquare',
    color: '#1a73e8',
    primaryRoute: '/tasks',
    routes: ['/tasks'],
    apiPrefixes: ['/api/tasks'],
    permissions: ['view_tasks'],
    builtIn: false,
  },
  {
    id: 'laundry',
    name: 'Laundry',
    nameFr: 'Blanchisserie',
    nameAr: 'الغسيل',
    description: 'Track linen batches sent to laundry, manage returns and write off losses.',
    descriptionFr: 'Suivi des envois de linge, gestion des retours et déduction des pertes.',
    descriptionAr: 'تتبّع دفعات المفروشات المرسلة إلى الغسيل، وإدارة المُعاد منها وشطب الخسائر.',
    icon: 'WashingMachine',
    color: '#0b8043',
    primaryRoute: '/laundry',
    routes: ['/laundry'],
    apiPrefixes: ['/api/laundry'],
    permissions: ['view_laundry', 'manage_laundry'],
    subRoutes: [
      { href: '/laundry', label: 'Batches', labelFr: 'Lots', labelAr: 'الدفعات', permission: 'view_laundry' },
    ],
    builtIn: false,
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    nameFr: 'Cuisine',
    nameAr: 'المطبخ',
    description: 'Manage kitchen stock, recipes, and ingredient costs.',
    descriptionFr: 'Gérez le stock cuisine, les recettes et les coûts d\'ingrédients.',
    descriptionAr: 'إدارة مخزون المطبخ والوصفات وتكاليف المكونات.',
    icon: 'ChefHat',
    color: '#e37400',
    primaryRoute: '/kitchen',
    landingRoute: '/kitchen/home',
    routes: ['/kitchen'],
    apiPrefixes: ['/api/kitchen'],
    permissions: ['view_kitchen', 'manage_kitchen'],
    subRoutes: [
      { href: '/kitchen/stock',   label: 'Stock',   labelFr: 'Stock', labelAr: 'المخزون',    permission: 'view_kitchen' },
      { href: '/kitchen/recipes', label: 'Recipes', labelFr: 'Recettes', labelAr: 'الوصفات', permission: 'view_kitchen' },
    ],
    builtIn: false,
  },
  {
    id: 'reports',
    name: 'Reports',
    nameFr: 'Rapports',
    nameAr: 'التقارير',
    description: 'Revenue trends, bookings, conversion, and business KPIs.',
    descriptionFr: 'Tendances du chiffre d\'affaires, réservations, conversion et indicateurs clés.',
    descriptionAr: 'اتجاهات الإيرادات والحجوزات ومعدل التحويل ومؤشرات الأداء الرئيسية.',
    icon: 'BarChart',
    color: '#9334e6',
    primaryRoute: '/reports',
    routes: ['/reports'],
    apiPrefixes: ['/api/reports'],
    permissions: ['view_reports'],
    builtIn: false,
  },
  {
    // Built in so a support channel is always available, whatever the plan.
    id: 'support',
    name: 'Support',
    nameFr: 'Assistance',
    nameAr: 'الدعم',
    description: 'Open support cases with the platform team and follow their progress.',
    descriptionFr: 'Ouvrir des demandes auprès de l\'équipe de la plateforme et suivre leur avancement.',
    descriptionAr: 'افتح طلبات دعم لدى فريق المنصة وتابع تقدمها.',
    icon: 'LifeBuoy',
    color: '#5f6368',
    primaryRoute: '/support',
    routes: ['/support'],
    apiPrefixes: ['/api/cases'],
    permissions: ['create_cases', 'view_all_cases'],
    subRoutes: [
      { href: '/support', label: 'Cases', labelFr: 'Demandes', labelAr: 'الطلبات', anyPermission: ['create_cases', 'view_all_cases'] },
    ],
    builtIn: true,
  },
];

/**
 * Picks the label for the UI language: `field` + "Fr" / "Ar" when present,
 * falling back to the English `field`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function localized(obj: any, field: string, lang: string): string {
  if (!obj) return '';
  const suffix = lang === 'fr' ? 'Fr' : lang === 'ar' ? 'Ar' : '';
  return (suffix && obj[field + suffix]) || obj[field] || '';
}

interface SubRouteFilterInput {
  permission?: string;
  anyPermission?: string[];
  hideIfPermission?: string;
}

/**
 * Shared visibility predicate — used wherever subRoutes are filtered by permission,
 * so the three independent filters (SideNav mobile drawer, SubNav, getActiveModule,
 * getModuleLandingHref) can't drift out of sync.
 */
export function isSubRouteVisible(
  sr: SubRouteFilterInput,
  perms: Record<string, boolean>,
): boolean {
  if (sr.permission && !perms[sr.permission]) return false;
  if (sr.anyPermission && !sr.anyPermission.some(p => perms[p])) return false;
  if (sr.hideIfPermission && perms[sr.hideIfPermission]) return false;
  return true;
}

interface ActiveModuleInput {
  isEnabled: boolean;
  permissions: string[];
  routes: string[];
  subRoutes?: SubRouteFilterInput[];
}

/**
 * Resolve the module whose routes match the current pathname and its visible
 * sub-routes. Shared by NavShell and SubNav so the layout and the bar stay in
 * sync — if the shell thinks there is no active module but SubNav picks a
 * different one, the 40px gap reserved for sub-routes would be wrong.
 */
export function getActiveModule<M extends ActiveModuleInput>(
  modules: M[],
  perms: Record<string, boolean>,
  pathname: string,
): { activeModule: M | undefined; visibleSubRoutes: NonNullable<M['subRoutes']> } {
  const activeModule = modules.find(mod =>
    mod.isEnabled &&
    mod.permissions.some(p => perms[p]) &&
    mod.routes.some(r => pathname.startsWith(r))
  );
  const visibleSubRoutes = (activeModule?.subRoutes ?? []).filter(
    sr => isSubRouteVisible(sr, perms)
  ) as NonNullable<M['subRoutes']>;
  return { activeModule, visibleSubRoutes };
}

interface LandingHrefInput {
  primaryRoute: string;
  landingRoute?: string;
  subRoutes?: Array<SubRouteFilterInput & { href: string }>;
}

/**
 * Where the left-nav link for a module should point. Rules:
 *  - If the module has a landingRoute AND the user has 2+ visible subRoutes,
 *    land on the dashboard.
 *  - If only one subRoute is visible, skip the dashboard and go straight to it
 *    (fewer clicks for restricted-access users).
 *  - Otherwise fall back to the module's primaryRoute.
 */
export function getModuleLandingHref<M extends LandingHrefInput>(
  mod: M,
  perms: Record<string, boolean>,
): string {
  const visible = (mod.subRoutes ?? []).filter(sr => isSubRouteVisible(sr, perms));
  if (mod.landingRoute && visible.length >= 2) return mod.landingRoute;
  if (visible.length === 1) return visible[0].href;
  return mod.primaryRoute;
}

export const MODULE_IDS = MODULE_REGISTRY.map(m => m.id);
