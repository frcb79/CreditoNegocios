import React from "react";
import { Route, useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { Lock, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import MainLayout from "@/components/MainLayout";
import Header from "@/components/Header";

interface ProtectedRouteProps {
  path: string;
  component: React.ComponentType<any>;
  allowedRoles?: string[];
  requiredModule?: string;
}

const DEFAULT_ROLE_MODULES: Record<string, string[]> = {
  super_admin: [
    "dashboard", "clientes", "creditos", "aprobaciones", "comisiones",
    "financieras", "sistema_productos", "red_brokers", "documentos",
    "reportes", "importacion", "usuarios", "configuracion"
  ],
  admin: [
    "dashboard", "clientes", "creditos", "aprobaciones", "comisiones",
    "financieras", "sistema_productos", "red_brokers", "documentos",
    "reportes", "importacion", "usuarios", "configuracion"
  ],
  master_broker: [
    "dashboard", "clientes", "creditos", "comisiones",
    "financieras", "sistema_productos", "red_brokers",
    "documentos", "reportes", "usuarios", "configuracion"
  ],
  broker: [
    "dashboard", "clientes", "creditos", "comisiones",
    "financieras", "sistema_productos", "documentos", "configuracion"
  ],
};

function GuardedContent({
  component: Component,
  allowedRoles,
  requiredModule,
  params,
}: {
  component: React.ComponentType<any>;
  allowedRoles?: string[];
  requiredModule?: string;
  params: any;
}) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  if (isLoading) {
    return null;
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  // Super admin always has unrestricted access
  if (user.role === "super_admin") {
    return <Component params={params} />;
  }

  let isAuthorized = true;
  let denialReason = "";

  // 1. Check allowed roles
  if (allowedRoles && allowedRoles.length > 0) {
    if (!allowedRoles.includes(user.role)) {
      isAuthorized = false;
      denialReason = "Esta sección está reservada para perfiles con facultades de supervisión o administración.";
    }
  }

  // 2. Check granular module permission
  if (isAuthorized && requiredModule) {
    if (requiredModule === "comisiones") {
      const userMemberships = (user as any)?.memberships || [];
      const isNonOriginatorOnly = userMemberships.length > 0 &&
        userMemberships.every((m: any) => m.role === 'member' && m.canOriginate === false) &&
        user.role !== 'super_admin' && user.role !== 'admin' && user.role !== 'master_broker';
      if (isNonOriginatorOnly) {
        isAuthorized = false;
        denialReason = "El módulo de comisiones está disponible únicamente para cuentas habilitadas como originadores comerciales.";
      }
    }

    if (isAuthorized) {
      const permissions = (user.permissions as any) || {};
      const hasCustomModules = Array.isArray(permissions.modules) && permissions.modules.length > 0;
      const allowedModules = hasCustomModules
        ? permissions.modules
        : (DEFAULT_ROLE_MODULES[user.role] || DEFAULT_ROLE_MODULES.broker);

      if (!allowedModules.includes(requiredModule)) {
        isAuthorized = false;
        denialReason = "Tu cuenta no tiene habilitada esta sección actualmente. Si necesitas acceso, solicítalo a tu administrador.";
      }
    }
  }

  if (!isAuthorized) {
    return (
      <MainLayout>
        <Header
          title="Acceso restringido"
          subtitle="Esta sección no está habilitada para tu perfil actual"
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <div className="flex flex-col items-center justify-center min-h-[50vh] p-6 text-center bg-card border border-border rounded-lg max-w-xl mx-auto">
            <div className="w-14 h-14 rounded-full bg-destructive/10 border border-destructive/20 flex items-center justify-center mb-4 text-destructive">
              <Lock className="w-7 h-7" />
            </div>

            <h2 className="text-xl font-bold tracking-tight text-foreground mb-2">
              No tienes permisos para ver esta sección
            </h2>

            <p className="text-muted-foreground max-w-md mb-6 text-sm leading-relaxed">
              {denialReason || "Tu perfil actual no cuenta con las autorizaciones necesarias para ingresar a esta ruta."}
            </p>

            <div className="flex items-center gap-3">
              <Button
                variant="default"
                onClick={() => setLocation("/")}
                className="gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Volver al Dashboard
              </Button>
            </div>
          </div>
        </main>
      </MainLayout>
    );
  }

  return <Component params={params} />;
}

export function ProtectedRoute({
  path,
  component,
  allowedRoles,
  requiredModule,
}: ProtectedRouteProps) {
  return (
    <Route path={path}>
      {(params) => (
        <GuardedContent
          component={component}
          allowedRoles={allowedRoles}
          requiredModule={requiredModule}
          params={params}
        />
      )}
    </Route>
  );
}
