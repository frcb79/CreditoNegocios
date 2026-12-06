import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { isSidebarItemActive } from "@/lib/sidebarNavigation";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/contexts/NotificationContext";
import { buildApiUrl } from "@/lib/runtimeConfig";
import {
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  PieChart,
  Users,
  CreditCard,
  Repeat,
  Network,
  Clock,
  DollarSign,
  Building2,
  Layers,
  FileText,
  BarChart3,
  FileSpreadsheet,
  ClipboardList,
  Users2,
  Settings,
  HelpCircle,
  Megaphone,
  Tag,
  LogOut,
  type LucideIcon,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";

interface NavItemDef {
  name: string;
  href: string;
  icon: LucideIcon;
  section: "operacion" | "catalogos" | "supervision" | "admin";
  adminOnly?: boolean;
  platformAdminOnly?: boolean;
  superAdminOnly?: boolean;
  brokerOnly?: boolean;
}

const navigation: NavItemDef[] = [
  // Operación
  { name: 'Dashboard', href: '/', icon: PieChart, section: "operacion" },
  { name: 'Clientes', href: '/clientes', icon: Users, section: "operacion" },
  { name: 'Gestión de Créditos', href: '/creditos', icon: CreditCard, section: "operacion" },
  { name: 'Renovaciones', href: '/re-gestion', icon: Repeat, section: "operacion" },
  // Catálogos y Productos
  { name: 'Financieras', href: '/financieras', icon: Building2, section: "catalogos" },
  { name: 'Productos', href: '/sistema-productos', icon: Layers, section: "catalogos" },
  { name: 'Comisiones', href: '/comisiones', icon: DollarSign, section: "catalogos" },
  { name: 'Recursos comerciales', href: '/recursos-comerciales', icon: Megaphone, section: "catalogos" },
  { name: 'Documentos', href: '/documentos', icon: FileText, section: "catalogos" },
  // Supervisión y Red
  { name: 'Aprobaciones', href: '/solicitudes-pendientes', icon: Clock, platformAdminOnly: true, section: "supervision" },
  { name: 'Red de Brokers', href: '/red-brokers', icon: Network, adminOnly: true, section: "supervision" },
  { name: 'Auditoría Administrativa', href: '/admin/auditoria', icon: ClipboardList, superAdminOnly: true, section: "supervision" },
  { name: 'Reportes', href: '/reportes', icon: BarChart3, adminOnly: true, section: "supervision" },
];

const adminNavigation: NavItemDef[] = [
  { name: 'Importación', href: '/importacion-masiva', icon: FileSpreadsheet, adminOnly: true, section: "admin" },
  { name: 'Usuarios', href: '/admin/usuarios', icon: Users2, adminOnly: true, section: "admin" },
];

const bottomNavigation = [
  { name: 'Ayuda', href: '/ayuda', icon: HelpCircle },
  { name: 'Configuración', href: '/configuracion', icon: Settings },
];

// Distinct, low-emphasis role identification in the identity footer (desktop and mobile).
const ROLE_BADGE: Record<string, { label: string; classes: string }> = {
  super_admin: { label: "Super Admin", classes: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900/30 dark:text-blue-200 dark:border-blue-800" },
  admin: { label: "Admin", classes: "bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-900/30 dark:text-violet-200 dark:border-violet-800" },
  master_broker: { label: "Master Broker", classes: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-200 dark:border-emerald-800" },
  broker: { label: "Broker", classes: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600" },
};
const fallbackRoleBadge = { label: "Usuario", classes: "bg-slate-100 text-slate-700 border-slate-200" };

const sectionLabels: Record<string, string> = {
  operacion: "Operación",
  catalogos: "Catálogos",
  supervision: "Supervisión",
  admin: "Administración",
};

export default function Sidebar() {
  const [location] = useLocation();
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const SIDEBAR_PREF_KEY = "cn_sidebar_collapsed";
  const [sidebarPreference, setSidebarPreference] = useState<boolean | null>(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_PREF_KEY);
      if (saved === "true") return true;
      if (saved === "false") return false;
      return null;
    } catch {
      return null;
    }
  });
  const [compactViewport, setCompactViewport] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 1279px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1279px)");
    const sync = () => setCompactViewport(media.matches);
    sync(); media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const isCollapsed = sidebarPreference ?? compactViewport;
  const toggleDesktopSidebar = () => {
    const next = !isCollapsed;
    setSidebarPreference(next);
    try {
      localStorage.setItem(SIDEBAR_PREF_KEY, String(next));
    } catch {
      // ignore private storage restrictions
    }
  };

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin' || user?.role === 'master_broker';
  const isFullAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  
  const { data: allTargets } = useQuery<any[]>({
    queryKey: ["/api/credit-submission-targets"],
    enabled: isFullAdmin,
  });

  const winnersPendingDispersal = allTargets?.filter(
    (t: any) => (t.status === 'selected_winner' || t.isWinner) && t.status !== 'dispersed'
  ).length || 0;

  const totalPendingAdmin = allTargets?.filter(
    (t: any) => t.status === 'pending_admin'
  ).length || 0;

  const { data: userTenants } = useQuery<any[]>({
    queryKey: ["/api/tenants"],
    enabled: !!user,
  });
  const hasTenantOrg = Boolean(userTenants && userTenants.length > 0);

  const filteredNavigation = navigation.filter(item => {
    if (item.platformAdminOnly && !isFullAdmin) return false;
    if (item.superAdminOnly && user?.role !== "super_admin") return false;
    if (item.adminOnly && !isAdmin) return false;
    if (item.brokerOnly && isFullAdmin) return false;
    return true;
  });
  
  const adminItems: NavItemDef[] = isFullAdmin
    ? [
        ...adminNavigation,
        // Administrative promo catalogue remains in UserManagement, reachable directly.
        { name: 'Beneficios y promociones', href: '/admin/usuarios?tab=promos', icon: Tag, section: "admin" as const },
      ]
    : (hasTenantOrg
        ? [{ name: 'Mi Organización', href: '/admin/usuarios', icon: Users2, section: "admin" }]
        : []);

  const baseItems = [...filteredNavigation, ...adminItems];

  // Granular module filtering based on user.permissions.modules
  const userPermissions = (user?.permissions as any) || {};
  const allowedModules: string[] | undefined = Array.isArray(userPermissions.modules) ? userPermissions.modules : undefined;

  const hrefToModule: Record<string, string> = {
    '/': 'dashboard',
    '/clientes': 'clientes',
    '/creditos': 'creditos',
    '/mis-solicitudes': 'creditos',
    '/re-gestion': 'creditos',
    '/red-brokers': 'red_brokers',
    '/solicitudes-pendientes': 'aprobaciones',
    '/comisiones': 'comisiones',
    '/financieras': 'financieras',
    '/sistema-productos': 'sistema_productos',
    '/documentos': 'documentos',
    '/reportes': 'reportes',
    '/importacion-masiva': 'importacion',
    '/admin/usuarios': 'usuarios',
    '/configuracion': 'configuracion',
    '/recursos-comerciales': 'recursos_comerciales',
  };

  // Non-originator check: Collaborators with canOriginate: false do not see Comisiones
  const userMemberships = (user as any)?.memberships || [];
  const isNonOriginatorOnly = userMemberships.length > 0 &&
    userMemberships.every((m: any) => m.role === 'member' && m.canOriginate === false) &&
    !isFullAdmin && user?.role !== 'master_broker';

  const allNavigationItems = (user?.role === 'super_admin' || !allowedModules || allowedModules.length === 0)
    ? baseItems.filter(item => !(item.href === '/comisiones' && isNonOriginatorOnly))
    : baseItems.filter(item => {
        if (item.href === '/comisiones' && isNonOriginatorOnly) return false;
        if (item.href === '/admin/usuarios' && hasTenantOrg) return true;
        // Biblioteca educativa/comercial: visible para cualquier cuenta con rol
        // válido; no existe un módulo RBAC legado "recursos_comerciales".
        // El acceso real también se verifica en ProtectedRoute.
        if (item.href === '/recursos-comerciales') return true;
        const modKey = hrefToModule[item.href];
        return !modKey || allowedModules.includes(modKey);
      });

  // Group items by section preserving order
  const sectionsOrder: Array<"operacion" | "catalogos" | "supervision" | "admin"> = [
    "operacion",
    "catalogos",
    "supervision",
    "admin",
  ];

  const groupedItems = sectionsOrder.map((sec) => ({
    section: sec,
    label: sectionLabels[sec],
    items: allNavigationItems.filter((item) => item.section === sec),
  })).filter((grp) => grp.items.length > 0);

  useEffect(() => {
    setIsMobileOpen(false);
  }, [location]);

  // The onboarding tour opens/closes the real mobile drawer before targeting
  // a specific link. Normal navigation and users' manual menu controls remain
  // unchanged; listeners are removed whenever Sidebar unmounts.
  useEffect(() => {
    const onTourSidebar = (event: Event) => {
      const desired = (event as CustomEvent<{ open: boolean }>).detail?.open;
      if (typeof desired === "boolean" && window.innerWidth < 1024) {
        setIsMobileOpen(desired);
      }
    };
    window.addEventListener("creditonegocios:tour-sidebar", onTourSidebar);
    return () => window.removeEventListener("creditonegocios:tour-sidebar", onTourSidebar);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsMobileOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isMobileOpen) {
        setIsMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileOpen]);

  const handleLogout = async () => {
    const logoutCandidates = [
      { method: 'GET', url: buildApiUrl('/api/logout') },
      { method: 'POST', url: buildApiUrl('/api/logout') },
      { method: 'POST', url: buildApiUrl('/api/auth/logout') },
    ];

    for (const candidate of logoutCandidates) {
      try {
        const response = await fetch(candidate.url, {
          method: candidate.method,
          credentials: 'include',
        });

        if (response.ok || response.status === 401 || response.redirected) {
          break;
        }
      } catch {
        // Try next candidate and always finish with local redirect.
      }
    }

    window.location.assign('/');
  };

  const SidebarContent = ({ collapsed = false, testIdSuffix = '' }: { collapsed?: boolean; testIdSuffix?: string }) => (
    <div className="flex flex-col h-full min-h-0">
      {/* Brand Header: Institutional #1f476b band integrating the logo cleanly */}
      <div className={cn("bg-[#1f476b] border-b border-white/15 flex items-center justify-center flex-shrink-0", collapsed ? "p-2 h-[68px]" : "px-4 py-2.5 h-[68px]")}>
        {collapsed ? (
          <div className="w-9 h-9 bg-[#05478a] border border-white/25 rounded-md flex items-center justify-center">
            <span className="text-white font-bold text-sm tracking-tight">CN</span>
          </div>
        ) : (
          <div className="h-10 w-full flex items-center justify-center overflow-hidden px-1">
            <img 
              src="/credito-negocios-07.jpg" 
              alt="Credito Negocios" 
              className="h-10 max-h-10 w-auto max-w-[196px] object-contain object-center" 
              style={{ clipPath: "inset(1px)" }}
            />
          </div>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav aria-label="Navegación principal" className={cn(
        "cn-sidebar-nav flex-1 min-h-0 py-2 space-y-2 overflow-y-auto overscroll-contain",
        collapsed ? "px-2" : "px-2.5"
      )}>
        {groupedItems.map((grp, grpIdx) => (
          <div key={grp.section} className="space-y-0.5">
            {!collapsed ? (
              <div className="px-2.5 pt-1 pb-0.5 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {grp.label}
                </span>
                {grpIdx > 0 && <span className="h-px flex-1 ml-2 bg-sidebar-border/70" />}
              </div>
            ) : grpIdx > 0 ? (
              <div className="my-1.5 border-t border-sidebar-border/70 mx-1" />
            ) : null}

            {grp.items.map((item) => {
              const isActive = isSidebarItemActive(location, window.location.search, item.href);
              const IconComp = item.icon;
              const pendingBadgeCount =
                item.href === '/solicitudes-pendientes'
                  ? (winnersPendingDispersal > 0 ? winnersPendingDispersal : totalPendingAdmin)
                  : 0;
              
              return (
                <Link key={item.name} href={item.href} onClick={() => setIsMobileOpen(false)} className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <div
                    className={cn(
                      "flex items-center rounded-md font-medium transition-colors cursor-pointer relative",
                      collapsed ? "justify-center p-2" : "justify-between px-2.5 py-1.5 text-[13.5px]",
                      isActive
                        ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-sm"
                        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    )}
                    data-testid={`nav-${item.name.toLowerCase().replace(/\s+/g, '-')}${testIdSuffix}`}
                    title={collapsed ? (pendingBadgeCount > 0 ? `${item.name} (${pendingBadgeCount} pendientes)` : item.name) : undefined}
                  >
                    <div className={cn("flex items-center min-w-0", collapsed ? "" : "gap-2.5")}>
                      <IconComp className={cn(
                        "flex-shrink-0",
                        collapsed ? "h-5 w-5" : "h-[17px] w-[17px]",
                        isActive ? "text-sidebar-primary-foreground" : "text-sidebar-foreground/85"
                      )} />
                      {!collapsed && (
                        <span className="truncate text-[13.5px] font-medium tracking-tight">
                          {item.name}
                        </span>
                      )}
                    </div>
                    {collapsed && pendingBadgeCount > 0 && (
                      <span
                        className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold bg-amber-700 text-white flex items-center justify-center tabular-nums"
                        aria-label={`${pendingBadgeCount} aprobaciones pendientes`}
                      >
                        {pendingBadgeCount > 99 ? '99+' : pendingBadgeCount}
                      </span>
                    )}
                    {!collapsed && item.href === '/solicitudes-pendientes' && winnersPendingDispersal > 0 && (
                      <span
                        className="ml-auto inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-700 text-white tabular-nums"
                        title={`${winnersPendingDispersal} propuesta(s) ganadora(s) por dispersar`}
                      >
                        {winnersPendingDispersal}
                      </span>
                    )}
                    {!collapsed && item.href === '/solicitudes-pendientes' && winnersPendingDispersal === 0 && totalPendingAdmin > 0 && (
                      <span
                        className={cn(
                          "ml-auto inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums",
                          isActive ? "bg-white/20 text-white" : "bg-amber-100 text-amber-900 border border-amber-300"
                        )}
                      >
                        {totalPendingAdmin}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer: User Identity + Settings + Logout */}
      <div className={cn(
        "border-t border-sidebar-border mt-auto flex-shrink-0 bg-sidebar space-y-1.5",
        collapsed ? "p-2" : "p-2.5"
      )}>
        {/* User Identity Mini-Card */}
        <div className={cn(
          "rounded-md border border-sidebar-border bg-card",
          collapsed ? "p-1.5 flex justify-center" : "p-2"
        )}>
          <div className={cn("flex items-center", collapsed ? "justify-center" : "gap-2.5")}>
            <div className={cn(
              "w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0 overflow-hidden border border-sidebar-border",
              (user?.profileImageUrl || (user as any)?.customLogo) ? "bg-transparent" : "bg-[#05478a]"
            )}>
              {user?.profileImageUrl || (user as any)?.customLogo ? (
                <img
                  src={user?.profileImageUrl || (user as any)?.customLogo}
                  alt="Foto"
                  className="w-full h-full object-contain"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <span className="text-white font-semibold text-xs">
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </span>
              )}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1 leading-tight">
                <p className="font-semibold text-xs text-sidebar-foreground truncate" title={`${user?.firstName} ${user?.lastName}`}>
                  {user?.firstName} {user?.lastName}
                </p>
                <div className="flex items-center gap-1 mt-0.5">
                  <span
                    data-testid={`sidebar-role-badge${testIdSuffix}`}
                    className={cn(
                      "inline-flex max-w-[145px] items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide leading-tight",
                      (ROLE_BADGE[user?.role || ""] || fallbackRoleBadge).classes
                    )}
                  >
                    {(ROLE_BADGE[user?.role || ""] || fallbackRoleBadge).label}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions: Settings & Logout */}
        <div className="space-y-0.5">
          {bottomNavigation.map((item) => {
            const isActive = location === item.href;
            const BottomIcon = item.icon;
            
            return (
              <Link key={item.name} href={item.href} onClick={() => setIsMobileOpen(false)} className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <div
                  className={cn(
                    "flex items-center rounded-md font-medium transition-colors cursor-pointer",
                    collapsed ? "justify-center p-2" : "gap-2.5 px-2.5 py-1.5 text-[13.5px]",
                    isActive
                      ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-sm"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                  data-testid={`nav-${item.name.toLowerCase()}${testIdSuffix}`}
                  title={collapsed ? item.name : undefined}
                >
                  <BottomIcon className={cn("flex-shrink-0", collapsed ? "h-5 w-5" : "h-[17px] w-[17px]")} />
                  {!collapsed && <span className="text-[13.5px] font-medium tracking-tight">{item.name}</span>}
                </div>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={handleLogout}
            className={cn(
              "flex items-center rounded-md text-sidebar-foreground hover:bg-destructive/10 hover:text-destructive transition-colors w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              collapsed ? "justify-center p-2" : "gap-2.5 px-2.5 py-1.5 text-[13.5px]"
            )}
            data-testid={`nav-logout${testIdSuffix}`}
            title={collapsed ? "Cerrar Sesión" : undefined}
          >
            <LogOut className={cn("flex-shrink-0", collapsed ? "h-5 w-5" : "h-[17px] w-[17px]")} />
            {!collapsed && <span className="text-[13.5px] font-medium tracking-tight">Cerrar Sesión</span>}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        onClick={() => setIsMobileOpen(true)}
        className="fixed top-2.5 left-2.5 sm:left-4 z-40 lg:hidden bg-card/90 hover:bg-muted h-10 w-10 flex items-center justify-center rounded-lg border border-border shadow-xs transition-colors"
        aria-label="Abrir menú de navegación"
        data-testid="button-open-sidebar"
      >
        <Menu className="h-5 w-5 text-foreground" />
      </button>

      {isMobileOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile sidebar */}
      <div 
        role={isMobileOpen ? "dialog" : undefined}
        aria-modal={isMobileOpen ? "true" : undefined}
        aria-hidden={!isMobileOpen}
        aria-label="Menú de navegación"
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 h-dvh shadow-lg flex flex-col transform transition-transform duration-300 ease-in-out lg:hidden",
          isMobileOpen ? "translate-x-0" : "-translate-x-full invisible"
        )}
        style={{ 
          backgroundColor: 'var(--sidebar-background)', 
          borderRight: '1px solid var(--sidebar-border)' 
        }}
      >
        <button
          type="button"
          onClick={() => setIsMobileOpen(false)}
          className="absolute top-3.5 right-3 p-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="Cerrar menú de navegación"
          data-testid="button-close-sidebar"
        >
          <X className="h-5 w-5" />
        </button>
        
        <SidebarContent collapsed={false} testIdSuffix="-mobile" />
      </div>

      {/* Desktop sidebar */}
      <div
        data-testid="desktop-sidebar"
        className={cn(
          "hidden lg:flex flex-col bg-sidebar shadow-sm border-r border-sidebar-border transition-all duration-300 ease-in-out shrink-0 h-dvh sticky top-0 self-start z-40",
          isCollapsed ? "w-16" : "w-60"
        )}
      >
        <button
          type="button"
          onClick={toggleDesktopSidebar}
          className="absolute -right-3 top-[54px] z-40 bg-card border border-sidebar-border rounded-full p-1 shadow-sm hover:bg-sidebar-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={isCollapsed ? "Expandir sidebar" : "Colapsar sidebar"}
          aria-expanded={!isCollapsed}
          data-testid="button-toggle-sidebar"
        >
          {isCollapsed ? (
            <ChevronRight className="h-3.5 w-3.5 text-sidebar-foreground" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5 text-sidebar-foreground" />
          )}
        </button>
        
        <SidebarContent collapsed={isCollapsed} />
      </div>
    </>
  );
}
