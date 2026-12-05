import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/contexts/NotificationContext";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { Link, useLocation } from "wouter";
import {
  CheckCheck,
  CheckCircle2,
  Clock,
  DollarSign,
  FileText,
  Info,
  Layers,
  UserCheck,
  type LucideIcon,
} from "lucide-react";

const notificationTypeConfig: Record<string, { icon: LucideIcon; badge: string; badgeClass: string; iconColor: string; targetHref: string }> = {
  credit_expiring: {
    icon: Clock,
    badge: "Vencimiento",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    iconColor: "text-amber-700",
    targetHref: "/re-gestion",
  },
  document_pending: {
    icon: FileText,
    badge: "Documento",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
    iconColor: "text-primary",
    targetHref: "/documentos",
  },
  credit_approved: {
    icon: CheckCircle2,
    badge: "Aprobación",
    badgeClass: "bg-[#e5f4ef] text-[#065f46] border-emerald-200",
    iconColor: "text-[#007f68]",
    targetHref: "/creditos",
  },
  commission_received: {
    icon: DollarSign,
    badge: "Comisión",
    badgeClass: "bg-primary/10 text-primary border-primary/20",
    iconColor: "text-primary",
    targetHref: "/comisiones",
  },
  client_created: {
    icon: UserCheck,
    badge: "Cliente",
    badgeClass: "bg-slate-100 text-slate-800 border-slate-200",
    iconColor: "text-slate-700",
    targetHref: "/clientes",
  },
  prospect_received: {
    icon: UserCheck,
    badge: "Prospecto",
    badgeClass: "bg-[#e5f4ef] text-[#065f46] border-emerald-200",
    iconColor: "text-[#007f68]",
    targetHref: "/clientes?tab=recibidos",
  },
  prospect_profile_received: {
    icon: UserCheck,
    badge: "Perfil",
    badgeClass: "bg-[#e5f4ef] text-[#065f46] border-emerald-200",
    iconColor: "text-[#007f68]",
    targetHref: "/clientes?tab=recibidos",
  },
  credit_created: {
    icon: Layers,
    badge: "Expediente",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
    iconColor: "text-indigo-700",
    targetHref: "/creditos",
  },
};

export default function NotificationsPanel() {
  const { notifications, unreadCount, markAsRead } = useNotifications();
  const [, setLocation] = useLocation();
  const recentNotifications = notifications.slice(0, 5);

  const handleNotificationOpen = (notification: any, targetHref: string) => {
    if (!notification.isRead) {
      markAsRead(notification.id);
    }
    if (notification.relatedId && (notification.type === "credit_approved" || notification.type === "credit_created")) {
      setLocation(`/creditos?open=${encodeURIComponent(notification.relatedId)}`);
      return;
    }
    if (notification.relatedId && notification.type === "client_created") {
      setLocation(`/clientes/${encodeURIComponent(notification.relatedId)}`);
      return;
    }
    setLocation(targetHref);
  };

  return (
    <Card className="border border-border/80 bg-card" data-testid="notifications-panel-card">
      <CardHeader className="p-4 pb-3 border-b border-border/50">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <CardTitle className="text-sm font-semibold text-foreground tracking-tight leading-none">
              Requieren atención
            </CardTitle>
            {unreadCount > 0 ? (
              <Badge
                className="inline-flex items-center justify-center bg-amber-100 text-amber-900 border border-amber-300 text-[11px] px-2 py-0.5 font-semibold leading-none rounded-full shrink-0"
                data-testid="notification-count"
              >
                {unreadCount > 99 ? '99+' : unreadCount} pendientes
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="inline-flex items-center justify-center text-[11px] text-muted-foreground border-border px-2 py-0.5 font-normal leading-none rounded-full shrink-0"
                data-testid="notification-count"
              >
                Al día
              </Badge>
            )}
          </div>
          <Link href="/notificaciones">
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7 px-2 text-primary hover:text-primary-dark font-medium"
              data-testid="button-view-all-notifications"
            >
              Bandeja completa →
            </Button>
          </Link>
        </div>
      </CardHeader>

      <CardContent className="p-4">
        <div className="space-y-2.5">
          {recentNotifications.length === 0 ? (
            <div className="text-center py-8 border border-dashed border-border/70 rounded-md flex flex-col items-center gap-1">
              <CheckCheck className="w-6 h-6 text-muted-foreground/60 mb-1" />
              <p className="text-xs font-medium text-foreground">Todo al corriente</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                No tienes solicitudes ni alertas que requieran tu acción inmediata
              </p>
            </div>
          ) : (
            recentNotifications.map((notification) => {
              const cfg = notificationTypeConfig[notification.type] || {
                icon: Info,
                badge: "Aviso",
                badgeClass: "bg-muted text-muted-foreground border-border",
                iconColor: "text-muted-foreground",
                targetHref: "/notificaciones",
              };
              const IconComp = cfg.icon;

              return (
                <div
                  key={notification.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleNotificationOpen(notification, cfg.targetHref)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleNotificationOpen(notification, cfg.targetHref); } }}
                  className={`p-2.5 rounded-md border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    !notification.isRead
                      ? 'border-primary/35 bg-primary/5 hover:bg-accent/60'
                      : 'border-border/60 bg-muted/20 hover:bg-muted/50'
                  }`}
                  data-testid={`notification-${notification.id}`}
                >
                  <div className="flex items-start space-x-2.5">
                    <div className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 bg-card border border-border/60">
                      <IconComp className={`w-3.5 h-3.5 ${cfg.iconColor}`} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between flex-wrap gap-1 mb-0.5">
                        <span className={`text-[11px] uppercase tracking-wider px-1.5 py-0.5 rounded border font-semibold ${cfg.badgeClass}`}>
                          {cfg.badge}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatDistanceToNow(new Date(notification.createdAt!), {
                            addSuffix: true,
                            locale: es,
                          })}
                        </span>
                      </div>

                      <p className={`text-xs text-foreground break-words ${!notification.isRead ? 'font-semibold' : 'font-medium'}`}>
                        {notification.title}
                      </p>
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5 leading-snug">
                        {notification.message}
                      </p>
                    </div>

                    {!notification.isRead && (
                      <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mt-1.5" title="No leído"></span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}
