import { useState, useEffect } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { User } from "@shared/schema";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import InviteBrokerModal from "@/components/Modals/InviteBrokerModal";
import SuperAdminBrokerDossierDialog from "@/components/Users/SuperAdminBrokerDossierDialog";
import BulkBrokerInvitationModal from "@/components/Modals/BulkBrokerInvitationModal";
import PendingBrokerInvitations from "@/components/Brokers/PendingBrokerInvitations";
import MyCommissionRatesModal from "@/components/Commissions/MyCommissionRatesModal";
import MasterBrokerOversight from "@/components/Commercial/MasterBrokerOversight";
import {
  Network,
  Users,
  Building2,
  Save,
  RotateCcw,
  Loader2,
  UserPlus,
  Upload,
  Percent,
  CheckCircle2,
  DollarSign,
  Crown,
  ChevronDown,
  ChevronUp,
  Search,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
  Briefcase,
  AlertTriangle
} from "lucide-react";

function getBrokerStatusBadge(brokerUser: any) {
  if (brokerUser?.status === 'suspended') {
    return (
      <Badge 
        variant="outline"
        className="bg-amber-50 text-amber-700 border-amber-300 font-semibold text-xs"
      >
        Suspendido
      </Badge>
    );
  }
  if (brokerUser?.status === 'inactive' || brokerUser?.isActive === false) {
    return (
      <Badge 
        variant="outline"
        className="bg-slate-100 text-slate-600 border-slate-300 font-semibold text-xs"
      >
        Inactivo
      </Badge>
    );
  }
  if (brokerUser?.registrationStatus === 'pending') {
    return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-xs">Pendiente de registro</Badge>;
  }
  if (brokerUser?.registrationStatus === "awaiting_first_access") return <Badge variant="outline" className="text-xs">Pendiente de primer acceso</Badge>;
  return (
    <Badge 
      variant="outline"
      className="bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold text-xs"
    >
      Activo
    </Badge>
  );
}

function MasterBrokerRatesConfig({ user }: { user: any }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [ratesForm, setRatesForm] = useState<Record<string, { apertura: string; sobretasa?: string; renovacion?: string }>>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [changedInstitutionIds, setChangedInstitutionIds] = useState<string[]>([]);
  const [offerEditorOpen, setOfferEditorOpen] = useState(false);

  const { data: ratesData, isLoading } = useQuery<{
    rates: Record<string, any>;
    offerItems?: Array<{ offerId: string }>;
    items: Array<{
      institutionId: string;
      institutionName: string;
      logoUrl?: string;
      category?: string;
      masterCeiling: { total: number; apertura: number; sobretasa: number; renovacion: number };
      defaultBroker: { total: number; apertura: number; sobretasa: number; renovacion: number };
      offerCount: number;
      offerRates: Array<{ offerId: string; offerName: string; versionNumber: number; apertura: number; renovacion: number }>;
      assignedRate: { apertura: number; sobretasa?: number; renovacion?: number } | null;
    }>;
  }>({
    queryKey: ["/api/master-broker/network-rates"],
  });

  // Initialize form when data loads
  useEffect(() => {
    if (ratesData?.items) {
      const initial: Record<string, { apertura: string; sobretasa?: string; renovacion?: string }> = {};
      ratesData.items.forEach(item => {
        const assigned = item.assignedRate;
        initial[item.institutionId] = {
          apertura: String(assigned?.apertura ?? item.defaultBroker.apertura ?? 0),
          // Zero is a valid optional value; internal dimensions never render.
          sobretasa: "0",
          renovacion: String(assigned?.renovacion ?? item.defaultBroker.renovacion ?? 0),
        };
      });
      setRatesForm(initial);
      setHasChanges(false);
      setChangedInstitutionIds([]);
    }
  }, [ratesData]);

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await apiRequest("PUT", "/api/master-broker/network-rates", { rates: payload });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/master-broker/network-rates"] });
      queryClient.invalidateQueries({ queryKey: ["/api/financial-institutions"] });
      setHasChanges(false);
      setChangedInstitutionIds([]);
      toast({
        title: "Comisiones de Red Guardadas",
        description: "El esquema de comisiones para tu equipo ha sido actualizado.",
      });
    },
    onError: (err: any) => {
      toast({
        title: "Error al guardar",
        description: err.message || "No se pudieron guardar las comisiones",
        variant: "destructive",
      });
    },
  });

  const handleRateChange = (instId: string, field: 'apertura' | 'sobretasa' | 'renovacion', value: string) => {
    setRatesForm(prev => ({
      ...prev,
      [instId]: {
        ...prev[instId],
        [field]: value,
      }
    }));
    setHasChanges(true);
    setChangedInstitutionIds(prev => prev.includes(instId) ? prev : [...prev, instId]);
  };

  const handleSave = () => {
    // Publish only rates the Master explicitly edited. Sending all 26
    // suggested defaults would unintentionally assign the entire network.
    const changedItems = (ratesData?.items || []).filter(item =>
      changedInstitutionIds.includes(item.institutionId));
    if (!changedItems.length) return;
    if (ratesData?.items) {
      for (const item of changedItems) {
        const val = parseFloat(ratesForm[item.institutionId]?.apertura || '0');
        const ceiling = item.masterCeiling.apertura;
        const renovacion = parseFloat(ratesForm[item.institutionId]?.renovacion || '0');
        if (!Number.isFinite(val) || !Number.isFinite(renovacion) ||
            val < 0 || renovacion < 0 || val > ceiling || renovacion > item.masterCeiling.renovacion) {
          toast({
            title: "Tasa no permitida",
            description: `Para ${item.institutionName}, la apertura máxima es ${ceiling}% y la renovación máxima ${item.masterCeiling.renovacion}%.`,
            variant: "destructive",
          });
          return;
        }
      }
    }
    // Never transmit empty inputs as NaN. Renewal is optional (0%), and
    // overrate is never distributable to the Master/Broker network.
    const sanitized = Object.fromEntries(changedItems.map(item => [
      item.institutionId,
      {
        apertura: ratesForm[item.institutionId]?.apertura?.trim() || "0",
        renovacion: ratesForm[item.institutionId]?.renovacion?.trim() || "0",
        sobretasa: "0",
      },
    ]));
    saveMutation.mutate(sanitized);
  };

  const importRatesTemplate = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || !ratesData?.items) return;
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = wb.Sheets["Comisiones de Red"];
      if (!sheet) throw new Error("Falta la hoja Comisiones de Red");
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet);
      if (!rows.length) throw new Error("Archivo sin registros");
      const known = new Map(ratesData.items.map(item => [item.institutionId, item]));
      const next = { ...ratesForm };
      const seen = new Set<string>();
      for (const row of rows) {
        const id = String(row.Clave_Financiera || "").trim();
        const item = known.get(id);
        if (!item || seen.has(id)) throw new Error("Clave financiera inválida o duplicada");
        seen.add(id);
        const a = Number(row.Red_Apertura_Pct);
        const r = Number(row.Red_Renovacion_Pct);
        if (!Number.isFinite(a) || !Number.isFinite(r) || a < 0 || r < 0 ||
            a > item.masterCeiling.apertura || r > item.masterCeiling.renovacion) {
          throw new Error("Comisiones fuera de los techos de " + item.institutionName);
        }
        next[id] = { apertura: String(a), renovacion: String(r), sobretasa: "0" };
      }
      setRatesForm(next);
      setHasChanges(true);
      setChangedInstitutionIds(prev => Array.from(new Set(prev.concat(Array.from(seen)))));
      toast({ title: "Excel validado", description: seen.size + " financieras listas para revisar y guardar." });
    } catch (error: any) {
      toast({ title: "Archivo rechazado", description: error.message || "Datos inválidos", variant: "destructive" });
    } finally {
      input.value = "";
    }
  };

  const downloadRatesTemplate = async () => {
    const XLSX = await import("xlsx");
    const rows = (ratesData?.items || []).map(item => ({
      Clave_Financiera: item.institutionId,
      Financiera: item.institutionName,
      Techo_Apertura_Pct: item.masterCeiling.apertura,
      Techo_Renovacion_Pct: item.masterCeiling.renovacion,
      Red_Apertura_Pct: Number(ratesForm[item.institutionId]?.apertura || 0),
      Red_Renovacion_Pct: Number(ratesForm[item.institutionId]?.renovacion || 0)
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Comisiones de Red");
    const offers = (ratesData?.items || []).flatMap(item => item.offerRates.map(offer => ({
      Financiera: item.institutionName,
      Oferta: offer.offerName,
      Version: offer.versionNumber,
      Techo_Master_Apertura_Pct: offer.apertura,
      Techo_Master_Renovacion_Pct: offer.renovacion,
    })));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(offers), "Topes por Oferta");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ["Comisiones de mi red"],
      ["Editar exclusivamente Red_Apertura_Pct y Red_Renovacion_Pct en Comisiones de Red."],
      ["Una sola asignación por financiera. Los techos son los mínimos de sus ofertas."],
      ["La pestaña Topes por Oferta es de consulta. No cambies claves ni porcentajes techo."],
      ["Si el límite de una comisión es 0%, no se podrá asignar un porcentaje mayor."],
      ["Subir Excel valida datos en pantalla; sólo Guardar Comisiones de Red efectúa el cambio."]
    ]), "Instrucciones");
    XLSX.writeFile(wb, "CN_Comisiones_de_Red.xlsx");
  };

  if (isLoading) {
    return (
      <div className="space-y-4 py-4">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  // Fuente única para asignaciones: por oferta/version. El editor antiguo por
  // financiera se mantiene sólo como compatibilidad con servidores anteriores.
  if (Array.isArray(ratesData?.offerItems)) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="text-base font-semibold">Comisiones por oferta para tu red</h3>
        <p className="text-sm text-slate-600">
          Asigna a tus brokers porcentajes de apertura y renovación por producto.
          Los valores sugeridos son una referencia opcional por oferta. Puedes modificarlos dentro de tus límites.
        </p>
        <Button type="button" onClick={() => setOfferEditorOpen(true)}
          data-testid="open-master-offer-commission-editor">
          <Percent className="w-4 h-4 mr-2" /> Administrar comisiones por oferta
        </Button>
        <MyCommissionRatesModal open={offerEditorOpen} onOpenChange={setOfferEditorOpen} />
      </div>
    );
  }

  const items = ratesData?.items || [];

  return (
    <div className="space-y-6">
      {/* Banner explicativo fintech institucional */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 border border-slate-800 shadow-sm flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-3.5 flex-1 min-w-[280px]">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-400/20 flex items-center justify-center flex-shrink-0 text-blue-400 mt-0.5">
            <Network className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h4 className="font-semibold text-slate-100 text-sm">
              Autonomía de Comisiones para tu Red de Brókers
            </h4>
            <p className="text-xs text-slate-300 leading-relaxed font-normal">
              Puedes asignar porcentajes a los brókers de tu red, respetando los límites de cada oferta. Tu <strong className="text-emerald-400 font-semibold">margen estimado</strong> se calcula automáticamente.
            </p>
          </div>
        </div>
        {hasChanges && (
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm text-xs font-semibold flex-shrink-0 self-center gap-1.5"
          >
            {saveMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar Cambios
          </Button>
        )}
      </div>

      <Card className="border border-slate-200/80 shadow-sm overflow-hidden bg-white">
        <CardHeader className="p-5 border-b border-slate-100 flex flex-row items-center justify-between flex-wrap gap-3 bg-slate-50/40">
          <div>
            <CardTitle className="text-base font-semibold text-slate-900">
              Esquema de Comisiones por Financiera ({items.length} Activas)
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 mt-0.5">
              Ajusta la comisión de apertura asignada a tu equipo. El margen retenido se calcula en tiempo real.
            </CardDescription>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={downloadRatesTemplate}
            data-testid="master-download-rates">Descargar plantilla Excel</Button>
          <label className="cursor-pointer rounded-md border border-input px-3 py-1.5 text-xs font-semibold hover:bg-accent">
            Subir Excel
            <input type="file" className="sr-only" accept=".xlsx,.xls" onChange={importRatesTemplate}
              data-testid="master-upload-rates" />
          </label>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!hasChanges || saveMutation.isPending}
            className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold gap-1.5 disabled:opacity-50"
          >
            {saveMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar Comisiones de Red
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-sm text-left border-collapse">
              <thead className="bg-slate-50 text-slate-600 text-[11px] font-semibold uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">Financiera</th>
                  <th className="py-3 px-4 text-center">Techo Otorgado (MB)</th>
                  <th className="py-3 px-4 text-center w-48">Comisión para tu Red (%)</th>
                  <th className="py-3 px-4 text-center">Tu Margen Neto</th>
                  <th className="py-3 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-10 text-xs text-slate-500">
                      No hay financieras activas registradas en la plataforma.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const ceiling = item.masterCeiling.apertura;
                    const currentVal = ratesForm[item.institutionId]?.apertura ?? '';
                    const parsedVal = parseFloat(currentVal || '0');
                    const currentRenewal = ratesForm[item.institutionId]?.renovacion ?? '';
                    const renewalRate = parseFloat(currentRenewal || '0');
                    const isOverCeiling = parsedVal > ceiling || renewalRate > item.masterCeiling.renovacion;
                    const netMargin = Math.max(0, ceiling - parsedVal);
                    const renewalMargin = Math.max(0, item.masterCeiling.renovacion - renewalRate);

                    return (
                      <tr key={item.institutionId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 font-medium text-slate-900">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-semibold text-xs flex-shrink-0">
                              <Building2 className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="font-semibold text-xs text-slate-900">{item.institutionName}</p>
                              {item.category && (
                                <p className="text-[11px] text-slate-500 capitalize">{item.category}</p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200 font-semibold text-xs">
                            {ceiling.toFixed(2)}% Apertura
                          </Badge>
                          <p className="text-[10px] text-slate-600 mt-1 font-medium">
                            {item.masterCeiling.renovacion.toFixed(2)}% Renovación
                          </p>
                          <p className="text-[10px] text-slate-400 mt-1">
                            Límite conservador de {item.offerCount} ofertas publicadas
                          </p>
                          {item.offerRates.length > 0 && (
                            <details className="mt-1 text-left text-[10px] text-slate-600">
                              <summary className="cursor-pointer text-blue-700">Ver topes por oferta</summary>
                              {item.offerRates.map(offer => (
                                <p key={offer.offerId} className="mt-1">
                                  {offer.offerName}: apertura {offer.apertura.toFixed(2)}% · renovación {offer.renovacion.toFixed(2)}%
                                </p>
                              ))}
                            </details>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <div className="max-w-[140px] mx-auto space-y-1">
                            <p className="text-[10px] text-slate-500">Apertura</p>
                            <div className="relative">
                              <Input
                                type="number"
                                step="0.1"
                                min="0"
                                max={ceiling}
                                value={currentVal}
                                onChange={(e) => handleRateChange(item.institutionId, 'apertura', e.target.value)}
                                className={`text-center font-semibold text-xs h-8 pr-6 rounded-lg ${isOverCeiling ? 'border-rose-300 bg-rose-50 text-rose-700 focus-visible:ring-rose-400' : 'border-slate-200'}`}
                                placeholder={`${item.defaultBroker.apertura || '0'}`}
                              />
                              <span className="absolute right-2.5 top-2 text-[11px] font-semibold text-slate-400 pointer-events-none">%</span>
                            </div>
                            <p className="text-[10px] text-slate-500">Renovación</p>
                            <div className="relative">
                              <Input type="number" step="0.01" min="0"
                                max={item.masterCeiling.renovacion}
                                value={currentRenewal}
                                onChange={e => handleRateChange(item.institutionId, 'renovacion', e.target.value)}
                                className="text-center font-semibold text-xs h-8 pr-6 rounded-lg border-slate-200"
                                aria-label={`Renovación para ${item.institutionName}`}
                              />
                              <span className="absolute right-2.5 top-2 text-[11px] font-semibold text-slate-400 pointer-events-none">%</span>
                            </div>
                            {isOverCeiling && (
                              <p className="text-[10px] text-rose-600 font-medium">
                                Excede techo de apertura o renovación
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-bold text-xs px-2.5 py-0.5">
                            {netMargin.toFixed(2)}% Neto
                          </Badge>
                          <p className="text-[10px] text-slate-500 mt-0.5 font-normal">
                            Renovación: {renewalMargin.toFixed(2)}% · retención antes de impuestos
                          </p>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-[11px] text-slate-500 hover:text-slate-900 h-7 px-2"
                            onClick={() => {
                              handleRateChange(item.institutionId, 'apertura', String(item.defaultBroker.apertura));
                              handleRateChange(item.institutionId, 'renovacion', String(item.defaultBroker.renovacion));
                            }}
                            title="Restablecer a la tasa sugerida por defecto"
                          >
                            <RotateCcw className="w-3 h-3 mr-1" />
                            Sugerida ({item.defaultBroker.apertura}%)
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function BrokerNetworkComponent() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [dossierUser, setDossierUser] = useState<User|null>(null);
  const [showBulkInviteModal, setShowBulkInviteModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeNetworkTab, setActiveNetworkTab] = useState("master_brokers");
  const [expandedMasterBroker, setExpandedMasterBroker] = useState<string | null>(null);

  const { data: networkData, isLoading } = useQuery<any>({
    queryKey: ["/api/broker-network"],
    refetchInterval: 60000,
  });

  if (isLoading || isAuthLoading) {
    return (
      <Card className="border border-slate-200/80 shadow-sm">
        <CardHeader className="border-b border-slate-100 p-5">
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent className="p-5 space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center space-x-4 p-4 border border-slate-100 rounded-xl">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-28" />
              </div>
              <Skeleton className="h-6 w-16" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  // Si es un Master Broker regular (retorna un array plano de brokers)
  if (!isAdmin) {
    const brokers: User[] = Array.isArray(networkData) ? networkData : [];

    return (
      <div className="space-y-6">
        <Tabs defaultValue="team" className="space-y-6">
          <TabsList className="bg-slate-100 p-1 rounded-xl h-10 inline-flex w-auto border border-slate-200/60 max-w-full overflow-x-auto">
            <TabsTrigger 
              value="team" 
              className="flex items-center gap-2 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs rounded-lg px-4 py-1.5 text-slate-600 transition-all whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5" />
              Mi Equipo ({brokers.length})
            </TabsTrigger>
            <TabsTrigger 
              value="oversight" 
              className="flex items-center gap-2 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs rounded-lg px-4 py-1.5 text-slate-600 transition-all whitespace-nowrap shrink-0"
              data-testid="tab-master-broker-oversight"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              Supervisión Comercial
            </TabsTrigger>
            <TabsTrigger 
              value="rates" 
              className="flex items-center gap-2 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs rounded-lg px-4 py-1.5 text-slate-600 transition-all whitespace-nowrap shrink-0"
            >
              <Percent className="w-3.5 h-3.5" />
              Comisiones de mi Red
            </TabsTrigger>
          </TabsList>

          <TabsContent value="team" className="space-y-6 mt-4">
            {brokers.length === 0 ? (
              <Card className="border border-slate-200/80 shadow-sm bg-white">
                <CardHeader className="border-b border-slate-100 p-5">
                  <CardTitle className="text-base font-semibold text-slate-900">Mi Red de Brokers</CardTitle>
                </CardHeader>
                <CardContent className="p-10 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-400">
                    <Users className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 mb-1">Aún no tienes brokers en tu equipo</h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mb-5">
                    Invita a nuevos brokers para expandir tu red y recibir comisiones por cada colocación de crédito que gestionen.
                  </p>
                  <Button 
                    className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold gap-1.5"
                    onClick={() => setShowInviteModal(true)}
                    data-testid="button-invite-broker"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Invitar Primer Broker
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Card className="border border-slate-200/80 shadow-sm bg-white">
                    <CardContent className="p-4 flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 flex-shrink-0">
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 font-medium">Brokers en tu Equipo</p>
                        <p className="text-xl font-bold text-slate-900">{brokers.length}</p>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="border border-slate-200/80 shadow-sm bg-white">
                    <CardContent className="p-4 flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 flex-shrink-0">
                        <DollarSign className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 font-medium">Comisiones de Red</p>
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px] font-semibold mt-0.5">
                          Habilitadas
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="border border-slate-200/80 shadow-sm bg-white">
                    <CardContent className="p-4 flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 flex-shrink-0">
                        <UserCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 font-medium">Brokers Activos</p>
                        <p className="text-xl font-bold text-slate-900">{brokers.filter(b => b.isActive).length}</p>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Card className="border border-slate-200/80 shadow-sm bg-white overflow-hidden">
                  <CardHeader className="p-5 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-50/40">
                    <div>
                      <CardTitle className="text-base font-semibold text-slate-900">Brokers en mi Red</CardTitle>
                      <CardDescription className="text-xs text-slate-500 mt-0.5">
                        Equipo activo de brokers autorizados para originar solicitudes bajo tu supervisión.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link href="/admin/usuarios">
                        <Button variant="outline" size="sm" className="text-xs font-semibold text-slate-700 border-slate-200 hover:bg-slate-50 gap-1.5">
                          <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                          Roles y Permisos
                        </Button>
                      </Link>
                      <Button 
                        className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold gap-1.5 shadow-xs"
                        size="sm"
                        onClick={() => setShowInviteModal(true)}
                        data-testid="button-invite-broker"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Invitar Broker
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="p-5">
                    <div className="space-y-3">
                      {brokers.map((broker) => (
                        <div
                          key={broker.id}
                          className="flex items-center justify-between p-3.5 border border-slate-200/80 rounded-xl hover:bg-slate-50/60 transition-colors bg-white"
                          data-testid={`broker-${broker.id}`}
                        >
                          <div className="flex items-center space-x-3.5">
                            <Avatar className="h-10 w-10 border border-slate-200">
                              <AvatarFallback className="bg-slate-900 text-white font-semibold text-xs">
                                {broker.firstName?.[0]}{broker.lastName?.[0]}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <h3 className="font-semibold text-xs sm:text-sm text-slate-900">
                                {broker.firstName} {broker.lastName}
                              </h3>
                              <p className="text-xs text-slate-500">{broker.email}</p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                Registro {broker.createdAt ? formatDistanceToNow(new Date(broker.createdAt), { 
                                  addSuffix: true, 
                                  locale: es 
                                }) : 'reciente'}
                              </p>
                            </div>
                          </div>
                          
                          <div className="text-right">
                            {getBrokerStatusBadge(broker)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          <TabsContent value="oversight" className="space-y-6 mt-4">
            <MasterBrokerOversight />
          </TabsContent>

          <TabsContent value="rates" className="space-y-6 mt-4">
            <MasterBrokerRatesConfig user={user} />
          </TabsContent>
        </Tabs>

        <InviteBrokerModal 
          isOpen={showInviteModal}
          onClose={() => setShowInviteModal(false)}
        />
      </div>
    );
  }

  // During a rolling release, wait for the API that supplies registration state.
  if (isAdmin && [...(networkData?.masterBrokers || []), ...(networkData?.allBrokers || [])]
      .some((person: any) => !person.registrationStatus)) {
    return <Card><CardContent className="p-6" role="status">Actualizando el estado de registro de la red…</CardContent></Card>;
  }

  // Vista exclusiva para SUPER ADMIN / ADMIN
  const allMasterBrokers = Array.isArray(networkData?.masterBrokers) ? networkData.masterBrokers : [];
  const allDirectBrokers = Array.isArray(networkData?.directBrokers)
    ? networkData.directBrokers
    : (Array.isArray(networkData?.independentBrokers) ? networkData.independentBrokers : []);
  const allBrokers = Array.isArray(networkData?.allBrokers) ? networkData.allBrokers : [];
  const registered = (person: any) => ["registered","awaiting_first_access"].includes(person?.registrationStatus);
  const dossierButton = (person: User) => user?.role==="super_admin" ? <Button size="sm" variant="outline" className="h-8 text-xs shrink-0" onClick={()=>setDossierUser(person)}>Ver expediente</Button> : null;
  const registeredMasters = allMasterBrokers.filter(registered);
  const registeredDirect = allDirectBrokers.filter(registered);
  const registeredBrokers = allBrokers.filter(registered);
  const masterBrokers = registeredMasters;
  const directBrokers = registeredDirect;

  const filteredMasterBrokers = masterBrokers.filter((mb: any) => {
    if (!mb) return false;
    const text = `${mb.firstName || ''} ${mb.lastName || ''} ${mb.email || ''} ${mb.brandName || ''}`.toLowerCase();
    return text.includes(searchTerm.toLowerCase());
  });

  const filteredDirectBrokers = directBrokers.filter((b: any) => {
    if (!b) return false;
    const text = `${b.firstName || ''} ${b.lastName || ''} ${b.email || ''}`.toLowerCase();
    return text.includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-6">
      {/* Resumen Global Institucional para Super Admin */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-slate-200/80 shadow-sm bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Master Brokers registrados</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{registeredMasters.length}</p>
              <p className="text-[11px] text-slate-400 mt-0.5 font-normal">{allMasterBrokers.length - registeredMasters.length} pendientes de registro</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center flex-shrink-0">
              <Network className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200/80 shadow-sm bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Brokers registrados en redes</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {registeredBrokers.filter((broker: any) => !!broker.masterBrokerId).length}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5 font-normal">{allBrokers.filter((b: any) => !!b.masterBrokerId && !registered(b)).length} pendientes en redes</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center flex-shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200/80 shadow-sm bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Brokers directos registrados</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{registeredDirect.length}</p>
              <p className="text-[11px] text-slate-400 mt-0.5 font-normal">{allDirectBrokers.length - registeredDirect.length} pendientes sin Master</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center flex-shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200/80 shadow-sm bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Brokers registrados</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{registeredBrokers.length}</p>
              <p className="text-[11px] text-slate-400 mt-0.5 font-normal">{allBrokers.length - registeredBrokers.length} pendientes de registro</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center flex-shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Barra de Búsqueda y Botones de Acción */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        {activeNetworkTab !== "invitaciones_pendientes" && <div className="flex-1 min-w-[280px] relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <Input 
            placeholder="Buscar por nombre, email o marca comercial..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-white pl-9 h-9 text-xs border-slate-200 rounded-lg"
          />
        </div>}
        {user?.role === "super_admin"&&<Button variant="outline" size="sm"
          onClick={()=>setShowBulkInviteModal(true)} data-testid="button-invite-bulk">
          <Upload className="w-4 h-4 mr-2"/> Invitar desde Excel
        </Button>}
        <Button 
          className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold gap-1.5 h-9"
          onClick={() => setShowInviteModal(true)}
          data-testid="button-invite-broker"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Invitar Broker Directo
        </Button>
      </div>

      {/* Pestañas de Gestión de Redes */}
      <Tabs value={activeNetworkTab} onValueChange={setActiveNetworkTab} className="w-full">
        <TabsList className="bg-slate-100 p-1 rounded-xl h-10 inline-flex w-auto border border-slate-200/60 max-w-full overflow-x-auto">
          <TabsTrigger 
            value="master_brokers" 
            className="flex items-center gap-2 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs rounded-lg px-4 py-1.5 text-slate-600 transition-all whitespace-nowrap shrink-0"
          >
            <Network className="w-3.5 h-3.5" />
            Master Brokers & Redes ({filteredMasterBrokers.length})
          </TabsTrigger>
          <TabsTrigger 
            value="direct_brokers" 
            className="flex items-center gap-2 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs rounded-lg px-4 py-1.5 text-slate-600 transition-all whitespace-nowrap shrink-0"
          >
            <Users className="w-3.5 h-3.5" />
            Brokers Directos ({filteredDirectBrokers.length})
          </TabsTrigger>
          {user?.role === "super_admin" && (
            <TabsTrigger value="invitaciones_pendientes" className="flex items-center gap-2 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs rounded-lg px-4 py-1.5 text-slate-600 whitespace-nowrap">
              <Mail className="w-3.5 h-3.5" /> Invitaciones pendientes
            </TabsTrigger>
          )}
        </TabsList>

        {/* 1. VISTA DE MASTER BROKERS Y SUS REDES */}
        <TabsContent value="master_brokers" className="mt-4 space-y-3">
          {filteredMasterBrokers.length === 0 ? (
            <Card className="border border-slate-200/80 shadow-sm bg-white">
              <CardContent className="p-8 text-center text-slate-500">
                <Network className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="text-xs font-medium">No se encontraron Master Brokers registrados.</p>
              </CardContent>
            </Card>
          ) : (
            filteredMasterBrokers.map((mb: any) => {
              const isExpanded = expandedMasterBroker === mb.id;
              const assignedBrokers = mb.networkBrokers || [];
              const registeredCount = assignedBrokers.filter(registered).length;
              const visibleBrokers = assignedBrokers.filter(registered);
              const networkCount = visibleBrokers.length;

              return (
                <Card key={mb.id} className="border border-slate-200/80 shadow-sm overflow-hidden bg-white">
                  <CardHeader className="bg-slate-50/50 p-4 border-b border-slate-100">
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <div className="flex items-center space-x-3">
                        <Avatar className="h-10 w-10 border border-slate-200">
                          <AvatarFallback className="bg-slate-900 text-white font-semibold text-xs">
                            {mb.firstName?.[0]}{mb.lastName?.[0]}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-slate-900 text-xs sm:text-sm">
                              {mb.firstName} {mb.lastName}
                            </h3>
                            {mb.brandName && (
                              <Badge variant="outline" className="bg-slate-100 text-slate-800 border-slate-300 text-[10px] font-semibold">
                                {mb.brandName}
                              </Badge>
                            )}
                            {getBrokerStatusBadge(mb)}
                          </div>
                          <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                            <span className="flex items-center gap-1"><Mail className="w-3 h-3 text-slate-400" /> {mb.email}</span>
                            {mb.phone && <span className="flex items-center gap-1">• <Phone className="w-3 h-3 text-slate-400" /> {mb.phone}</span>}
                          </p>
                          {(mb.status === 'suspended' || mb.status === 'inactive' || mb.isActive === false) && 
                           (mb.networkBrokers || []).filter((b: any) => b.isActive !== false && b.status !== 'inactive').length > 0 && (
                            <div className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md font-medium mt-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>Master Broker inactivo con {(mb.networkBrokers || []).filter((b: any) => b.isActive !== false && b.status !== 'inactive').length} brokers subordinados activos</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 flex-wrap">
                        {dossierButton(mb)}
                        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-xs font-semibold">
                          {registeredCount} registrados · {assignedBrokers.length - registeredCount} pendientes
                        </Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setExpandedMasterBroker(isExpanded ? null : mb.id)}
                          className="text-xs h-8 font-semibold text-slate-700 border-slate-200 hover:bg-slate-100 gap-1"
                        >
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          {isExpanded ? 'Ocultar' : 'Ver Brokers'}
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  {isExpanded && (
                    <CardContent className="p-4 bg-white">
                      {networkCount === 0 ? (
                        <div className="p-4 bg-slate-50 rounded-xl text-center text-xs text-slate-500 border border-dashed border-slate-200">
                          No hay brokers que coincidan con el filtro de registro seleccionado.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {visibleBrokers.map((broker: any) => (
                            <div 
                              key={broker.id}
                              className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl flex items-center justify-between hover:bg-slate-50 transition-colors"
                              data-testid={`broker-${broker.id}`}
                            >
                              <div className="flex items-center space-x-3">
                                <Avatar className="h-8 w-8 border border-slate-200">
                                  <AvatarFallback className="bg-slate-200 text-slate-700 text-xs font-semibold">
                                    {broker.firstName?.[0]}{broker.lastName?.[0]}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <p className="font-semibold text-xs text-slate-900">
                                    {broker.firstName} {broker.lastName}
                                  </p>
                                  <p className="text-[11px] text-slate-500">{broker.email}</p>
                                </div>
                              </div>
                              <div className="flex flex-wrap justify-end items-center gap-2">{getBrokerStatusBadge(broker)}{dossierButton(broker)}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  )}
                </Card>
              );
            })
          )}
        </TabsContent>

        {/* 2. VISTA DE BROKERS DIRECTOS INDEPENDIENTES */}
        <TabsContent value="direct_brokers" className="mt-4">
          <Card className="border border-slate-200/80 shadow-sm bg-white overflow-hidden">
            <CardHeader className="p-5 border-b border-slate-100 flex flex-row items-center justify-between flex-wrap gap-2 bg-slate-50/40">
              <div>
                <CardTitle className="text-base font-semibold text-slate-900">Brokers Directos · Crédito Negocios</CardTitle>
                <CardDescription className="text-xs text-slate-500 mt-0.5">
                  Brokers que operan directamente bajo Crédito Negocios, sin una capa de Master Broker.
                </CardDescription>
              </div>
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-xs font-semibold">
                {filteredDirectBrokers.length} brokers directos
              </Badge>
            </CardHeader>
            <CardContent className="p-5">
              {filteredDirectBrokers.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-xs">
                  No hay brokers directos de Crédito Negocios registrados.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredDirectBrokers.map((broker: any) => (
                    <div 
                      key={broker.id}
                      className="p-3.5 border border-slate-200/80 rounded-xl flex items-center justify-between hover:bg-slate-50/70 transition-colors bg-white"
                      data-testid={`broker-${broker.id}`}
                    >
                      <div className="flex items-center space-x-3">
                        <Avatar className="h-9 w-9 border border-slate-200">
                          <AvatarFallback className="bg-amber-100 text-amber-800 font-semibold text-xs">
                            {broker.firstName?.[0]}{broker.lastName?.[0]}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-semibold text-xs text-slate-900">
                            {broker.firstName} {broker.lastName}
                          </p>
                          <p className="text-xs text-slate-500">{broker.email}</p>
                          {broker.clabe ? (
                            <p className="text-[11px] text-emerald-700 font-medium mt-0.5 flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" /> CLABE Registrada
                            </p>
                          ) : (
                            <p className="text-[11px] text-slate-400 mt-0.5">Sin CLABE registrada</p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap justify-end items-center gap-2">{getBrokerStatusBadge(broker)}{dossierButton(broker)}</div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {user?.role === "super_admin" && (
          <TabsContent value="invitaciones_pendientes" className="mt-4">
            <PendingBrokerInvitations />
          </TabsContent>
        )}
      </Tabs>

      <InviteBrokerModal 
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
      />
      {user?.role === "super_admin" && <SuperAdminBrokerDossierDialog key={dossierUser?.id||"closed"} user={dossierUser} allUsers={[...allMasterBrokers,...allBrokers]} onClose={()=>setDossierUser(null)}/>}
      {user?.role === "super_admin"&&<BulkBrokerInvitationModal
        isOpen={showBulkInviteModal}
        onClose={()=>setShowBulkInviteModal(false)}
      />}
    </div>
  );
}
