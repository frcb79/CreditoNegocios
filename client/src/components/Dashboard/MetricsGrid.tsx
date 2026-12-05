import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Calculator,
  CheckCircle2,
  Clock,
  Coins,
  FileSpreadsheet,
  HandCoins,
  Layers,
  Network,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";

interface TrendData {
  current?: number;
  previous?: number;
  deltaPct: number;
  isPositive?: boolean;
  isNeutral?: boolean;
  label?: string;
}

interface DashboardMetrics {
  role: string;
  broker?: {
    pipelineRequests: number;
    disbursedCredits: number;
    disbursedVolume: number;
    commissionsPaid: number;
    commissionsPending: number;
    commissionsPendingCount?: number;
    commissionsTotal: number;
    avgTicket?: number;
  };
  masterBroker?: {
    activeBrokers: number;
    networkPipeline: number;
    directPipeline?: number;
    networkDisbursedVolume: number;
    networkDisbursedCredits?: number;
    networkCommissionsGross?: number;
    networkCommissionsToBrokers?: number;
    networkCommissionsNet?: number;
  };
  admin?: {
    totalPipeline: number;
    totalDisbursed: number;
    totalDisbursedVolume?: number;
    activeBrokers: number;
    activeMasterBrokers: number;
    pendingInvitations: number;
    publishedOffers: number;
    activeFinancialInstitutions: number;
    totalClients: number;
    newProspectsMonth?: number;
    avgTicket?: number;
    commissionsPendingTotal?: number;
    commissionsPendingCount?: number;
  };
  trend?: {
    pipeline: TrendData;
    disbursedVolume: TrendData;
    commissionsPaid: TrendData;
  };
}

export default function MetricsGrid() {
  const [, setLocation] = useLocation();
  const { data: metrics, isLoading } = useQuery<DashboardMetrics>({
    queryKey: ["/api/dashboard/metrics"],
    refetchOnWindowFocus: "always",
    staleTime: 0,
  });

  if (isLoading) {
    return (
      <div className="cn-kpi-grid grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 mb-2 sm:mb-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="border border-border/70 bg-card shadow-sm">
            <CardContent className="p-2.5 sm:p-4">
              <Skeleton className="h-3 w-3/4 mb-1.5 sm:h-3.5 sm:w-24 sm:mb-2" />
              <Skeleton className="h-5 w-4/5 mb-1 sm:h-7 sm:w-28 sm:mb-1.5" />
              <Skeleton className="h-3 w-full sm:w-36" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="cn-kpi-grid grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 mb-2 sm:mb-6">
        <Card className="border border-border/70 bg-card p-4">
          <CardContent className="p-2">
            <p className="text-center text-sm text-muted-foreground">Error al cargar métricas operativas</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isMasterBroker = metrics.role === 'master_broker';
  const isAdmin = metrics.role === 'admin' || metrics.role === 'super_admin';

  const formatCurrency = (amount: number) =>
    `$${amount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const renderTrendIndicator = (trend?: TrendData) => {
    if (!trend) return null;

    if (trend.label) {
      if (trend.isNeutral) {
        return <span className="text-xs text-muted-foreground">{trend.label}</span>;
      }
      const TrendIcon = trend.isPositive ? ArrowUp : ArrowDown;
      return (
        <span className={`text-xs font-medium inline-flex items-center gap-1 ${trend.isPositive ? 'text-[#007f68]' : 'text-destructive'}`}>
          <TrendIcon className="w-3 h-3 shrink-0" />
          {trend.label}
        </span>
      );
    }

    const isPositive = trend.deltaPct > 0;
    const isNeutral = trend.deltaPct === 0;

    if (isNeutral) {
      return <span className="text-xs text-muted-foreground">Activo en periodo</span>;
    }

    const TrendIcon = isPositive ? ArrowUp : ArrowDown;
    return (
      <span className={`text-xs font-medium inline-flex items-center gap-1 tabular-nums ${isPositive ? 'text-[#007f68]' : 'text-destructive'}`}>
        <TrendIcon className="w-3 h-3 shrink-0" />
        {Math.abs(trend.deltaPct).toFixed(1)}% vs mes anterior
      </span>
    );
  };

  interface MetricCardDef {
    title: string;
    value: string | number;
    subtitle?: string;
    trend?: TrendData;
    icon: LucideIcon;
    color: string;
    testId: string;
    onClick?: () => void;
  }

  // Broker metrics
  const brokerCards: MetricCardDef[] = metrics.broker ? [
    {
      title: "Solicitudes en Pipeline",
      value: metrics.broker.pipelineRequests,
      trend: metrics.trend?.pipeline,
      icon: Layers,
      color: "blue",
      testId: "metric-pipeline",
      onClick: () => setLocation('/creditos'),
    },
    {
      title: "Créditos Dispersados",
      value: `${metrics.broker.disbursedCredits}`,
      subtitle: `Volumen: ${formatCurrency(metrics.broker.disbursedVolume)}`,
      trend: metrics.trend?.disbursedVolume,
      icon: CheckCircle2,
      color: "green",
      testId: "metric-dispersed",
      onClick: () => setLocation('/creditos'),
    },
    {
      title: "Comisiones por Cobrar",
      value: formatCurrency(metrics.broker.commissionsPending),
      subtitle: `${metrics.broker.commissionsPendingCount || 0} pendientes de cobro`,
      icon: Clock,
      color: "orange",
      testId: "metric-pending-commissions",
      onClick: () => setLocation('/comisiones?filter=pending'),
    },
    {
      title: "Ticket Promedio",
      value: formatCurrency(metrics.broker.avgTicket || 0),
      subtitle: "Por colocación dispersada",
      icon: Calculator,
      color: "slate",
      testId: "metric-ticket-promedio",
    },
  ] : [];

  // Master Broker metrics (enfocados en la red autorizada sin mezclar dinero propio con el de brokers)
  const masterBrokerCards: MetricCardDef[] = metrics.masterBroker && metrics.broker ? [
    {
      title: "Pipeline de mi Red",
      value: `${metrics.masterBroker.networkPipeline} solicitudes`,
      subtitle: `Mi pipeline directo: ${metrics.masterBroker.directPipeline ?? 0}`,
      icon: Network,
      color: "blue",
      testId: "metric-network-pipeline",
      onClick: () => setLocation('/creditos'),
    },
    {
      title: "Volumen Colocado Red",
      value: formatCurrency(metrics.masterBroker.networkDisbursedVolume),
      subtitle: `${metrics.masterBroker.networkDisbursedCredits || 0} créditos dispersados por red`,
      icon: Coins,
      color: "green",
      testId: "metric-network-volume",
      onClick: () => setLocation('/creditos'),
    },
    {
      title: "Comisiones Propias Pendientes",
      value: formatCurrency(metrics.broker.commissionsPending),
      subtitle: `${metrics.broker.commissionsPendingCount || 0} liquidaciones pendientes a tu cuenta`,
      icon: HandCoins,
      color: "orange",
      testId: "metric-pending-commissions",
      onClick: () => setLocation('/comisiones?filter=pending'),
    },
    {
      title: "Brokers en mi Red",
      value: `${metrics.masterBroker.activeBrokers} activos`,
      subtitle: "Asignados a tu organización",
      icon: Users,
      color: "indigo",
      testId: "metric-network",
      onClick: () => setLocation('/red-brokers'),
    },
  ] : brokerCards;

  // Admin metrics (4 KPIs primarios arriba del pliegue + 4 indicadores compactos de red y catálogo)
  const adminPrimaryCards: MetricCardDef[] = metrics.admin ? [
    {
      title: "Pipeline Global",
      value: `${metrics.admin.totalPipeline} solicitudes`,
      trend: metrics.trend?.pipeline,
      icon: Layers,
      color: "blue",
      testId: "metric-total-pipeline",
      onClick: () => setLocation('/creditos'),
    },
    {
      title: "Colocación Global",
      value: `${metrics.admin.totalDisbursed} créditos`,
      subtitle: `Volumen: ${formatCurrency(metrics.admin.totalDisbursedVolume || 0)}`,
      trend: metrics.trend?.disbursedVolume,
      icon: Coins,
      color: "green",
      testId: "metric-total-dispersed",
      onClick: () => setLocation('/creditos'),
    },
    {
      title: "Comisiones por Pagar",
      value: formatCurrency(metrics.admin.commissionsPendingTotal || 0),
      subtitle: `${metrics.admin.commissionsPendingCount || 0} comisiones pendientes`,
      icon: FileSpreadsheet,
      color: "orange",
      testId: "metric-admin-commissions-pending",
      onClick: () => setLocation('/comisiones?filter=pending'),
    },
    {
      title: "Prospectos Nuevos",
      value: metrics.admin.newProspectsMonth ?? 0,
      subtitle: "Altas de clientes este mes, todos los canales",
      icon: UserPlus,
      color: "indigo",
      testId: "metric-new-prospects",
      onClick: () => setLocation("/clientes"),
    },
  ] : [];

  const adminSecondaryCards: MetricCardDef[] = metrics.admin ? [
    {
      title: "Brokers registrados",
      value: `${metrics.admin.activeBrokers}`,
      subtitle: `${metrics.admin.activeMasterBrokers} Master Broker${metrics.admin.activeMasterBrokers === 1 ? "" : "s"}`,
      icon: Users,
      color: "indigo",
      testId: "metric-active-brokers",
      onClick: () => setLocation('/red-brokers'),
    },
    {
      title: "Invitaciones pendientes",
      value: `${metrics.admin.pendingInvitations}`,
      subtitle: "Sin completar registro",
      icon: UserCheck,
      color: "orange",
      testId: "metric-pending-invitations",
      onClick: () => setLocation('/red-brokers'),
    },
    {
      title: "Ofertas publicadas",
      value: `${metrics.admin.publishedOffers}`,
      subtitle: `${metrics.admin.activeFinancialInstitutions} financieras activas`,
      icon: Building2,
      color: "green",
      testId: "metric-published-offers",
      onClick: () => setLocation('/financieras'),
    },
    {
      title: "Ticket Promedio Global",
      value: formatCurrency(metrics.admin.avgTicket || 0),
      subtitle: "Promedio por colocación",
      icon: Calculator,
      color: "slate",
      testId: "metric-avg-ticket",
    },
  ] : [];

  let displayCards: MetricCardDef[] = [];
  if (isAdmin) {
    displayCards = adminPrimaryCards;
  } else if (isMasterBroker) {
    displayCards = masterBrokerCards;
  } else {
    displayCards = brokerCards;
  }

  const iconStyles: Record<string, { bg: string; text: string }> = {
    blue: { bg: "bg-primary/10 text-primary", text: "text-primary" },
    green: { bg: "bg-[#e5f4ef] text-[#007f68]", text: "text-[#007f68]" },
    orange: { bg: "bg-amber-50 text-amber-800", text: "text-amber-800" },
    indigo: { bg: "bg-indigo-50 text-indigo-800", text: "text-indigo-800" },
    slate: { bg: "bg-slate-100 text-slate-700", text: "text-slate-700" },
  };

  return (
    <div className="space-y-3 mb-2 sm:mb-4">
      <div
        className="cn-kpi-grid grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4"
        data-testid="metrics-grid"
      >
        {displayCards.map((card, index) => {
          const style = iconStyles[card.color] || iconStyles.blue;
          const isClickable = !!card.onClick;
          const IconComp = card.icon;
          return (
            <Card
              key={index}
              className={`border border-border/80 bg-card transition-all duration-150 ${
                isClickable ? 'cursor-pointer hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring' : ''
              }`}
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              onKeyDown={isClickable ? e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); card.onClick?.(); } } : undefined}
              onClick={card.onClick}
            >
              <CardContent className="p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2 sm:gap-3">
                  <div className="flex-1 min-w-0">
                    <p
                      className="text-[11px] font-semibold text-muted-foreground leading-tight uppercase tracking-wider break-words"
                      data-testid={`${card.testId}-title`}
                    >
                      {card.title}
                    </p>
                    <p
                      className="text-base sm:text-xl font-bold text-foreground mt-1 tracking-tight tabular-nums cn-kpi-value break-words"
                      data-testid={`${card.testId}-value`}
                    >
                      {card.value}
                    </p>
                    <div className="mt-1 sm:min-h-[18px]">
                      {card.trend ? (
                        renderTrendIndicator(card.trend)
                      ) : card.subtitle ? (
                        <p className="text-xs leading-tight text-muted-foreground break-words">{card.subtitle}</p>
                      ) : null}
                    </div>
                  </div>
                  <div className={`hidden sm:flex w-9 h-9 rounded-md items-center justify-center flex-shrink-0 ${style.bg}`}>
                    <IconComp className="w-4 h-4" />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Admin / Super Admin secondary network & catalog summary strip (compact, zero data lost) */}
      {isAdmin && adminSecondaryCards.length > 0 && (
        <div
          className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 bg-card border border-border/80 rounded-lg px-3 py-2.5 sm:px-4"
          data-testid="admin-secondary-metrics"
        >
          {adminSecondaryCards.map((item) => {
            const IconComp = item.icon;
            const style = iconStyles[item.color] || iconStyles.slate;
            const isClickable = !!item.onClick;
            return (
              <div
                key={item.testId}
                role={isClickable ? "button" : undefined}
                tabIndex={isClickable ? 0 : undefined}
                onClick={item.onClick}
                onKeyDown={isClickable ? e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); item.onClick?.(); } } : undefined}
                className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 min-w-0 transition-colors ${
                  isClickable ? "cursor-pointer hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" : ""
                }`}
              >
                <div className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${style.bg}`}>
                  <IconComp className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-muted-foreground truncate" data-testid={`${item.testId}-title`}>
                    {item.title}
                  </p>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-sm font-bold text-foreground tabular-nums" data-testid={`${item.testId}-value`}>
                      {item.value}
                    </span>
                    {item.subtitle && (
                      <span className="text-xs text-muted-foreground truncate">{item.subtitle}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
