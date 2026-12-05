import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calculator, FileScan, ShieldCheck, Zap, type LucideIcon } from "lucide-react";

const upcomingFeatures: Array<{
  title: string;
  description: string;
  Icon: LucideIcon;
  iconColor: string;
  bgColor: string;
}> = [
  {
    title: "Calculadora de Créditos",
    description: "Simulación de escenarios de financiamiento, CAT y amortización para prospectos.",
    Icon: Calculator,
    iconColor: "text-[#05478a]",
    bgColor: "bg-[#05478a]/10",
  },
  {
    title: "Escáner OCR de Expedientes",
    description: "Extracción automática de datos desde constancias de situación fiscal y estados de cuenta.",
    Icon: FileScan,
    iconColor: "text-[#007f68]",
    bgColor: "bg-[#007f68]/10",
  },
  {
    title: "Portal del Cliente",
    description: "Espacio de autogestión remota y carga documental directa para solicitantes.",
    Icon: ShieldCheck,
    iconColor: "text-indigo-700",
    bgColor: "bg-indigo-500/10",
  },
  {
    title: "Adelanto de Comisión",
    description: "Dispersión anticipada de comisiones operadas sobre créditos aprobados.",
    Icon: Zap,
    iconColor: "text-amber-700",
    bgColor: "bg-amber-500/10",
  },
];

export default function QuickActionsGrid() {
  return (
    <Card className="border border-border/70 bg-card shadow-2xs" data-testid="upcoming-features-card">
      <CardHeader className="p-4 pb-2 border-b border-border/40">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <CardTitle className="text-sm font-semibold text-foreground tracking-tight">
              Lo que viene en Crédito Negocios
            </CardTitle>
            <span className="text-xs text-muted-foreground">
              (Evolución del producto y próximas herramientas operativas)
            </span>
          </div>
          <Badge variant="outline" className="text-[11px] text-muted-foreground border-border/60 font-medium">
            Hoja de ruta
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4">
        <div className="cn-kpi-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {upcomingFeatures.map((feature, index) => {
            const FeatureIcon = feature.Icon;
            return (
              <div
                key={index}
                className="border border-border/60 rounded-lg p-3 bg-muted/20 flex flex-col justify-between"
                data-testid={`quick-action-${index}`}
              >
                <div>
                  <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                    <div className={`w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0 ${feature.bgColor}`}>
                      <FeatureIcon className={`w-4 h-4 ${feature.iconColor}`} aria-hidden="true" />
                    </div>
                    <Badge
                      variant="outline"
                      className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground border-border/70 bg-card px-1.5 py-0"
                    >
                      Próximamente
                    </Badge>
                  </div>
                  <h4 className="text-xs font-semibold text-foreground mb-1" data-testid={`action-title-${index}`}>
                    {feature.title}
                  </h4>
                  <p className="text-xs text-muted-foreground leading-relaxed" data-testid={`action-description-${index}`}>
                    {feature.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
