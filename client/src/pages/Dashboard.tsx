import { useState } from "react";
import MainLayout from "@/components/MainLayout";
import Header from "@/components/Header";
import MetricsGrid from "@/components/Dashboard/MetricsGrid";
import CreditPipeline from "@/components/Dashboard/CreditPipeline";
import NotificationsPanel from "@/components/Dashboard/NotificationsPanel";
import ReGestionSection from "@/components/Dashboard/ReGestionSection";
import BrokerQuickStart from "@/components/Dashboard/BrokerQuickStart";
import CreditRequestModal from "@/components/Modals/CreditRequestModal";
import { Button } from "@/components/ui/button";
import { useUserTour } from "@/hooks/useUserTour";
import { useAuth } from "@/hooks/useAuth";
import { useLocation } from "wouter";
import FormalizationPendingBanner from "@/components/FormalizationPendingBanner";
import { FilePlus2, Network } from "lucide-react";

export default function Dashboard() {
  useUserTour();
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [showRequestModal, setShowRequestModal] = useState(false);

  const role = user?.role || 'broker';
  const isAdmin = role === 'admin' || role === 'super_admin';
  const isMasterBroker = role === 'master_broker';

  // Configuración de Header orientada a la acción principal por rol operativo
  const getHeaderConfig = () => {
    if (isAdmin) {
      return {
        title: "Dashboard Principal",
        subtitle: "Supervisión institucional de expedientes, colocación global y estado de la red",
        action: {
          label: "Ver Operaciones",
          href: "/creditos",
          icon: "arrow" as const,
        },
      };
    }
    if (isMasterBroker) {
      return {
        title: "Dashboard Principal",
        subtitle: "Monitoreo de expedientes, colocación y actividad comercial de tu red de brokers",
        action: {
          label: "Nuevo Cliente",
          href: "/clientes?new=1",
          icon: "plus" as const,
        },
      };
    }
    return {
      title: "Dashboard Principal",
      subtitle: "Gestión operativa de tus solicitudes de crédito, expedientes y cartera",
      action: {
        label: "Nuevo Cliente",
        href: "/clientes?new=1",
        icon: "plus" as const,
      },
    };
  };

  const headerConfig = getHeaderConfig();

  return (
    <MainLayout>
      <Header
        title={headerConfig.title}
        subtitle={headerConfig.subtitle}
        action={headerConfig.action}
      >
        {!isAdmin && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowRequestModal(true)}
            className="min-h-11 sm:min-h-9 h-auto text-xs font-medium gap-1.5"
            data-testid="button-dashboard-new-credit"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Nueva Solicitud</span>
          </Button>
        )}
        {isMasterBroker && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLocation("/red-brokers")}
            className="min-h-11 sm:min-h-9 h-auto text-xs font-medium gap-1.5"
            data-testid="button-dashboard-network"
          >
            <Network className="h-3.5 w-3.5" />
            <span>Gestionar Red</span>
          </Button>
        )}
      </Header>

      <main className="flex-1 p-3 sm:p-6 lg:p-8 overflow-y-auto space-y-3 sm:space-y-6">
        <FormalizationPendingBanner
          role={user?.role}
          userId={user?.id}
          onAction={() => setLocation("/configuracion?tab=documents")}
          testId="alert-dashboard-formalization"
          buttonTestId="button-dashboard-formalization"
        />

        {(role === "broker" || isMasterBroker) && user?.id && (
          <BrokerQuickStart userId={user.id} />
        )}

        {/* 1. ¿Cómo va mi operación y qué resultados genero? (Métricas y KPIs por rol) */}
        <section aria-label="Métricas de Operación">
          <MetricsGrid />
        </section>

        {/* 2. ¿Qué tengo que atender? y flujo activo (Pipeline + Requieren atención) */}
        <section aria-label="Operación en Curso y Pendientes" className="cn-dashboard-flow grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-6">
          <div className="lg:col-span-2">
            <CreditPipeline />
          </div>
          <div className="lg:col-span-1">
            <NotificationsPanel />
          </div>
        </section>

        {/* 3. Re-gestión comercial: Exclusivo para Broker y Master Broker (nunca Admin) */}
        {!isAdmin && (
          <section aria-label="Renovaciones y Re-gestión Comercial">
            <ReGestionSection />
          </section>
        )}
      </main>

      {!isAdmin && (
        <CreditRequestModal
          isOpen={showRequestModal}
          onClose={() => setShowRequestModal(false)}
        />
      )}
    </MainLayout>
  );
}
