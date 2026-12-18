import { clientProfileFormSchema as formSchema, clientProfileBaseSchema, newClientIntakeSchema, profileForPublicSubmission } from "@shared/clientProfileValidation";
import { useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InsertClient } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import CurrencyInput from "@/components/ui/currency-input";
import { User, TrendingUp, Trash2, Plus, Loader2, Info } from "lucide-react";
import { CommercialDuplicateAlert, type DuplicateCheckResult } from "@/components/Commercial/CommercialDuplicateAlert";
import { ANNUAL_INCOME_OPTIONS, getAnnualIncomeLabel } from "@shared/annualIncome";

interface ClientFormProps {
  client?: any;
  onSuccess?: () => void;
  onPublicSubmit?: (profile: Record<string, unknown>) => Promise<void>;
  onNewClientSubmit?: (profile: Record<string, unknown>) => Promise<void>;
  submitLabel?: string;
  initialSection?: "datos-basicos" | "perfilamiento";
}


export default function ClientForm({ client, onSuccess, onPublicSubmit, onNewClientSubmit, submitLabel, initialSection = "datos-basicos" }: ClientFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [clientType, setClientType] = useState<"persona_moral" | "fisica_empresarial" | "fisica" | "sin_sat">(client?.type || "fisica");
  const [openSections, setOpenSections] = useState<string[]>([initialSection]);
  const financialSections = [{id:"income",label:"Ingresos"},{id:"bureau",label:"Buró"},{id:"guarantees",label:"Garantías / SAT"},{id:"credits",label:"Créditos"}] as const;
  const [financialSection,setFinancialSection]=useState<typeof financialSections[number]["id"] | "all">("income");
  // The customer's own legal representative will receive LEG-10 OTP; never
  // substitute the Broker's business contact or personal email.
  const [clientRepresentativeName,setClientRepresentativeName]=useState<string>(
    (client?.legalRepresentative as any)?.name || (client?.legalRepresentative as any)?.fullName || ""
  );
  const [clientRepresentativeEmail,setClientRepresentativeEmail]=useState<string>(
    (client?.legalRepresentative as any)?.email || ""
  );
  const [repDetails,setRepDetails]=useState<any>(()=>client?.legalRepresentative||{});
  const [shareholder,setShareholder]=useState<any>(()=>client?.profilingData?.intakeShareholder||{});
  const [sameShareholder,setSameShareholder]=useState(false);
  const [duplicateCheckResult, setDuplicateCheckResult] = useState<DuplicateCheckResult | null>(null);
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);

  const runDuplicateCheck = async (rfcVal?: string, phoneVal?: string, emailVal?: string) => {
    if (onPublicSubmit || client?.id) return;
    const rfc = rfcVal !== undefined ? rfcVal : form.getValues("rfc");
    const phone = phoneVal !== undefined ? phoneVal : form.getValues("phone");
    const email = emailVal !== undefined ? emailVal : form.getValues("email");

    if (!rfc && !phone && !email) {
      setDuplicateCheckResult(null);
      return;
    }

    setIsCheckingDuplicate(true);
    try {
      const res = await apiRequest("POST", "/api/clients/check-duplicates", {
        rfc: rfc || undefined,
        phone: phone || undefined,
        email: email || undefined,
      });
      const data = await res.json();
      setDuplicateCheckResult(data);
    } catch {
      // Ignorar fallas silenciosas en verificación anticipada
    } finally {
      setIsCheckingDuplicate(false);
    }
  };

  const form = useForm<InsertClient>({
    shouldUnregister: false,
    resolver: zodResolver(client?.id&&!onPublicSubmit ? formSchema : clientProfileBaseSchema),
    defaultValues: {
      type: clientType,
      businessName: client?.businessName || "",
      firstName: client?.firstName || "",
      lastName: client?.lastName || "",
      rfc: client?.rfc || "",
      curp: client?.curp || "",
      email: client?.email || "",
      phone: client?.phone || "",
      street: client?.street || "",
      number: client?.number || "",
      interior: client?.interior || "",
      postalCode: client?.postalCode || "",
      state: client?.state || "",
      industry: client?.industry || "",
      yearsInBusiness: client?.yearsInBusiness ?? undefined,
      notes: client?.notes || "",
      profilingData: client?.profilingData || {},
      nivelEducacionAccionista: client?.nivelEducacionAccionista || "",
      tiempoActividad: client?.tiempoActividad || "",
      estadoCivil: client?.estadoCivil || "",
      sectoreEconomico: client?.sectoreEconomico || "",
      antiguedadEmpleo: client?.antiguedadEmpleo || "",
      // Campos específicos para Persona Moral
      ingresoMensualPromedio: client?.ingresoMensualPromedio || "",
      egresoMensualPromedio: client?.egresoMensualPromedio || "",
      ingresoAnual: client?.ingresoAnual || "",
      participacionVentasGobierno: client?.participacionVentasGobierno || "",
      ventasTerminalBancaria: client?.ventasTerminalBancaria || "",
      buroAccionistaPrincipal: client?.buroAccionistaPrincipal || "",
      buroEmpresa: client?.buroEmpresa || "",
      atrasosDeudas: client?.atrasosDeudas || "",
      atrasosDetalles: client?.atrasosDetalles || "",
      garantia: client?.garantia || "",
      garantiaDetalles: client?.garantiaDetalles || {},
      avalObligadoSolidario: client?.avalObligadoSolidario || "",
      satCiec: client?.satCiec || "",
      estadosFinancieros: client?.estadosFinancieros || "",
      opinionCumplimiento: client?.opinionCumplimiento || "",
      opinionDetalles: client?.opinionDetalles || "",
      creditosVigentes: client?.creditosVigentes || "",
      creditosVigentesDetalles: client?.creditosVigentesDetalles || [],
      // Nuevos campos específicos para Persona Física
      puesto: client?.puesto || "",
      antiguedadLaboral: client?.antiguedadLaboral || "",
      ingresoMensualPromedioComprobables: client?.ingresoMensualPromedioComprobables || "",
      ingresoMensualPromedioNoComprobables: client?.ingresoMensualPromedioNoComprobables || "",
      gastosFijosMensualesPromedio: client?.gastosFijosMensualesPromedio || "",
      buroPersonaFisica: client?.buroPersonaFisica || "",
      atrasosDeudasBuro: client?.atrasosDeudasBuro || "",
      atrasosDeudasBuroDetalles: client?.atrasosDeudasBuroDetalles || "",
      cuentaConGarantiaFisica: client?.cuentaConGarantiaFisica || "",
      garantiaFisicaDetalles: client?.garantiaFisicaDetalles || {},
      tieneAvalObligadoSolidarioFisica: client?.tieneAvalObligadoSolidarioFisica || "",
      observacionesAdicionalesFisica: client?.observacionesAdicionalesFisica || "",
      // Nuevos campos específicos para Sin SAT
      nombreComercial: client?.nombreComercial || "",
      ocupacion: client?.ocupacion || "",
      direccionNegocioAplica: client?.direccionNegocioAplica || "",
      esMismaDireccionNegocio: client?.esMismaDireccionNegocio || "",
      calleNegocio: client?.calleNegocio || "",
      numeroNegocio: client?.numeroNegocio || "",
      interiorNegocio: client?.interiorNegocio || "",
      codigoPostalNegocio: client?.codigoPostalNegocio || "",
      estadoNegocio: client?.estadoNegocio || "",
      ingresoMensualPromedioComprobablesSinSat: client?.ingresoMensualPromedioComprobablesSinSat || "",
      ingresoMensualPromedioNoComprobablesSinSat: client?.ingresoMensualPromedioNoComprobablesSinSat || "",
      gastosFijosMensualesPromedioSinSat: client?.gastosFijosMensualesPromedioSinSat || "",
      buroPersonaFisicaSinSat: client?.buroPersonaFisicaSinSat || "",
      atrasosDeudasBuroSinSat: client?.atrasosDeudasBuroSinSat || "",
      atrasosDeudasBuroDetallesSinSat: client?.atrasosDeudasBuroDetallesSinSat || "",
      cuentaConGarantiaSinSat: client?.cuentaConGarantiaSinSat || "",
      garantiaSinSatDetalles: client?.garantiaSinSatDetalles || {},
      tieneAvalObligadoSolidarioSinSat: client?.tieneAvalObligadoSolidarioSinSat || "",
      observacionesAdicionalesSinSat: client?.observacionesAdicionalesSinSat || "",
      ...client,
    },
  });

  // useFieldArray hook for managing multiple credits (unified for all client types)
  const { fields: creditFields, append: appendCredit, remove: removeCredit } = useFieldArray({
    control: form.control,
    name: "creditosVigentesDetalles",
  });

  const createMutation = useMutation({
    mutationFn: async (data: InsertClient) => {
      const response = await apiRequest("POST", "/api/clients", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/metrics"] });
      toast({
        title: "Cliente creado",
        description: "El cliente ha sido creado exitosamente.",
      });
      form.reset();
      onSuccess?.();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: InsertClient) => {
      const response = await apiRequest("PUT", `/api/clients/${client.id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
      toast({
        title: "Cliente actualizado",
        description: "El cliente ha sido actualizado exitosamente.",
      });
      onSuccess?.();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const publicMutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => (onNewClientSubmit||onPublicSubmit)!(data),
    onError: (error: Error) => toast({title: "No se pudo enviar el perfil", description: error.message, variant: "destructive"}),
  });

  const onSubmit = (data: InsertClient) => {
    // Si seleccionó SI en créditos vigentes, validar y filtrar
    let cleanedCredits: any[] = [];
    if (data.creditosVigentes === "si") {
      const rawCredits = data.creditosVigentesDetalles || [];
      cleanedCredits = Array.isArray(rawCredits) 
        ? rawCredits.filter((c: any) => c && (c.tipo?.trim() || c.institucion?.trim() || c.saldoOriginal || c.saldo || c.fechaInicio || c.fechaTermino))
        : [];
      

    }

    const submitData = {
      ...data,
      legalRepresentative: clientType === "persona_moral" ? {
        ...((client?.legalRepresentative && typeof client.legalRepresentative === "object" &&
              !Array.isArray(client.legalRepresentative)) ? client.legalRepresentative : {}),
        ...repDetails,
        name: clientRepresentativeName.trim(),
        email: clientRepresentativeEmail.trim().toLowerCase(),
      } : data.legalRepresentative,
      profilingData: {...(data.profilingData as any||{}),...(clientType==="persona_moral"?{intakeShareholder:sameShareholder?{...shareholder,name:clientRepresentativeName.trim(),rfc:repDetails.rfc,curp:repDetails.curp}:shareholder}:{})},
      creditosVigentesDetalles: data.creditosVigentes === "si" ? cleanedCredits : (client?.id ? (client.creditosVigentesDetalles||[]) : []),
      type: clientType,
    };

    if (!client?.id || onPublicSubmit) {
      const checked=newClientIntakeSchema.safeParse(submitData);
      if(!checked.success){setOpenSections(["datos-basicos","perfilamiento"]);setFinancialSection("all");for(const issue of checked.error.issues)form.setError(issue.path[0] as any,{type:"required",message:issue.message});toast({title:"Completa los campos obligatorios",description:checked.error.issues[0]?.message,variant:"destructive"});return;}
    }
    if (onPublicSubmit || onNewClientSubmit) {
      publicMutation.mutate(profileForPublicSubmission(submitData));
    } else if (client) {
      updateMutation.mutate(submitData);
    } else {
      createMutation.mutate(submitData);
    }
  };

  const isLoading = createMutation.isPending || updateMutation.isPending || publicMutation.isPending;
  const financialIndex = financialSections.findIndex(s=>s.id===financialSection);
  const inFinancial = openSections.includes("perfilamiento");
  const nextFinancial = inFinancial && financialIndex>=0 ? financialSections[financialIndex+1] : undefined;
  const hasNext = !inFinancial || !!nextFinancial;
  const goSection = (section: "datos-basicos" | "perfilamiento", step?: typeof financialSections[number]["id"]) => {
    setOpenSections([section]); if(step) setFinancialSection(step);
    requestAnimationFrame(()=>document.getElementById(section==="perfilamiento"?"financial-step-navigation":"profile-step-navigation")?.scrollIntoView({block:"start"}));
  };

  return (
    <Card className="border-border/80 shadow-sm max-w-5xl mx-auto" data-testid="client-advanced-profile-form">
      <CardHeader className="p-4 sm:p-6 border-b bg-muted/20">
        <CardTitle className="text-xl">{onPublicSubmit ? (submitLabel ? "Revisar perfil recibido" : "Completa tu información") : client ? "Completar o editar perfil" : "Nuevo Cliente"}</CardTitle>
        <p className="text-sm text-muted-foreground">Completa los datos básicos y el perfil financiero. No necesitas adjuntar documentos ni detallar créditos vigentes para el alta.</p>
      </CardHeader>
      <CardContent className="p-4 sm:p-6">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, () => {
            setOpenSections(["datos-basicos", "perfilamiento"]);
            setFinancialSection("all");
            toast({ title: "Revisa los campos señalados", description: "Completa los campos señalados según el perfil.", variant: "destructive" });
          })} className="space-y-6">
            {!onPublicSubmit && <nav id="profile-step-navigation" aria-label="Secciones del perfil" className="sticky top-0 z-10 grid grid-cols-2 gap-1 bg-background border rounded-lg p-1 shadow-sm">
              <Button type="button" aria-pressed={openSections.includes("datos-basicos")} variant={openSections.includes("datos-basicos")?"default":"ghost"} onClick={()=>goSection("datos-basicos")} data-testid="advanced-tab-contact" className="min-h-11 whitespace-normal text-xs sm:text-sm">Contacto / negocio</Button>
              <Button type="button" aria-pressed={openSections.includes("perfilamiento")} variant={openSections.includes("perfilamiento")?"default":"ghost"} onClick={()=>goSection("perfilamiento")} data-testid="advanced-tab-financial" className="min-h-11 whitespace-normal text-xs sm:text-sm">3. Perfil financiero</Button>
            </nav>}
            {/* Client Type Selection */}
            <div className="space-y-2" hidden={!onPublicSubmit && !openSections.includes("datos-basicos")}>
              <label className="text-sm font-medium text-gray-900">Tipo de Cliente</label>
              <Tabs value={clientType} onValueChange={(value) => {
                  const nextType = value as keyof typeof ANNUAL_INCOME_OPTIONS;
                  const currentAnnual = form.getValues("ingresoAnual");
                  setClientType(nextType);
                  form.setValue("type", nextType, { shouldValidate: true });
                  // Evitar conservar inadvertidamente un tramo exclusivo de otro perfil.
                  if (currentAnnual && !ANNUAL_INCOME_OPTIONS[nextType].some(o => o.value === currentAnnual)) {
                    form.setValue("ingresoAnual", "no-disponible", { shouldValidate: true });
                  }
                }}>
                <TabsList className="grid w-full grid-cols-4 h-auto bg-muted/30 gap-1 p-1 rounded-lg">
                  <TabsTrigger 
                    value="persona_moral" 
                    data-testid="tab-persona-moral" 
                    disabled={!!client} 
                    className="text-xs sm:text-sm py-2 data-[state=active]:border-blue-500 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-800 border-blue-200 bg-background hover:bg-blue-50 rounded-md transition-colors"
                  >
                    <span className="sm:hidden">PM</span><span className="hidden sm:inline">Persona Moral</span>
                  </TabsTrigger>
                  <TabsTrigger 
                    value="fisica_empresarial" 
                    data-testid="tab-pfae" 
                    disabled={!!client} 
                    className="text-xs sm:text-sm py-2 data-[state=active]:border-violet-500 data-[state=active]:bg-violet-50 data-[state=active]:text-violet-800 border-violet-200 bg-background hover:bg-violet-50 rounded-md transition-colors"
                  >
                    PFAE
                  </TabsTrigger>
                  <TabsTrigger 
                    value="fisica" 
                    data-testid="tab-fisica" 
                    disabled={!!client} 
                    className="text-xs sm:text-sm py-2 data-[state=active]:border-emerald-500 data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-800 border-emerald-200 bg-background hover:bg-emerald-50 rounded-md transition-colors"
                  >
                    <span className="sm:hidden">PF</span><span className="hidden sm:inline">Persona Física</span>
                  </TabsTrigger>
                  <TabsTrigger 
                    value="sin_sat" 
                    data-testid="tab-sin-sat" 
                    disabled={!!client} 
                    className="text-xs sm:text-sm py-2 data-[state=active]:border-slate-500 data-[state=active]:bg-slate-100 data-[state=active]:text-slate-800 border-slate-200 bg-background hover:bg-slate-50 rounded-md transition-colors"
                  >
                    Sin SAT
                  </TabsTrigger>
                </TabsList>
                
                <TabsContent value="fisica" className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nombre(s) *</FormLabel>
                          <FormControl>
                            <Input placeholder="Nombre(s)" {...field} value={field.value || ''} data-testid="input-first-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Apellidos *</FormLabel>
                          <FormControl>
                            <Input placeholder="Apellidos" {...field} value={field.value || ''} data-testid="input-last-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <FormField
                    control={form.control}
                    name="curp"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>CURP *</FormLabel>
                        <FormControl>
                          <Input placeholder="CURP" {...field} value={field.value || ''} data-testid="input-curp" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  {/* Datos Básicos para Personas Físicas */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="estadoCivil"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Estado Civil</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-fisica-marital-status">
                                <SelectValue placeholder="Seleccionar" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="soltero">Soltero(a)</SelectItem>
                              <SelectItem value="casado">Casado(a)</SelectItem>
                              <SelectItem value="divorciado">Divorciado(a)</SelectItem>
                              <SelectItem value="viudo">Viudo(a)</SelectItem>
                              <SelectItem value="union_libre">Unión Libre</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="dependientesEconomicos"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Número de Dependientes Económicos</FormLabel>
                          <FormControl>
                            <Input 
                              type="number"
                              placeholder="0"
                              {...field}
                              onChange={(e) => field.onChange(e.target.value)}
                              value={field.value ?? ''}
                              data-testid="input-fisica-dependents"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="nivelEducativo"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nivel de Educación</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-fisica-education">
                                <SelectValue placeholder="Seleccionar" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="primaria">Primaria</SelectItem>
                              <SelectItem value="secundaria">Secundaria</SelectItem>
                              <SelectItem value="preparatoria">Preparatoria</SelectItem>
                              <SelectItem value="universidad">Universidad</SelectItem>
                              <SelectItem value="posgrado">Posgrado</SelectItem>
                              <SelectItem value="otro">Otro</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="tipoVivienda"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Tipo de Vivienda</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-fisica-housing">
                                <SelectValue placeholder="Seleccionar" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="propia">Propia</SelectItem>
                              <SelectItem value="rentada">Rentada</SelectItem>
                              <SelectItem value="familiar">Familiar</SelectItem>
                              <SelectItem value="otra">Otra</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="antiguedadLaboral"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Antigüedad Laboral</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-fisica-work-seniority">
                                <SelectValue placeholder="Seleccionar" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="menos-6-meses">Menos de 6 meses</SelectItem>
                              <SelectItem value="6-12-meses">6 a 12 meses</SelectItem>
                              <SelectItem value="1-2-anos">1 a 2 años</SelectItem>
                              <SelectItem value="2-5-anos">2 a 5 años</SelectItem>
                              <SelectItem value="5-10-anos">5 a 10 años</SelectItem>
                              <SelectItem value="mas-10-anos">Más de 10 años</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="puesto"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Puesto</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="Ej. Gerente, Vendedor, Contador"
                              {...field}
                              value={field.value ?? ''}
                              data-testid="input-fisica-position"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </TabsContent>
                
                <TabsContent value="sin_sat" className="space-y-4">
                  <FormField control={form.control} name="yearsInBusiness" render={({field})=><FormItem><FormLabel>Antigüedad del negocio (años) *</FormLabel><FormControl><Input type="number" min={0} max={150} value={field.value??""} onChange={e=>field.onChange(e.target.value===""?undefined:Number(e.target.value))}/></FormControl><FormMessage/></FormItem>}/>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nombre(s) *</FormLabel>
                          <FormControl>
                            <Input placeholder="Nombre(s)" {...field} value={field.value || ''} data-testid="input-first-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Apellidos *</FormLabel>
                          <FormControl>
                            <Input placeholder="Apellidos" {...field} value={field.value || ''} data-testid="input-last-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="curp"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>CURP *</FormLabel>
                          <FormControl>
                            <Input placeholder="CURP" {...field} value={field.value || ''} data-testid="input-sinsat-curp" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="ocupacion"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Ocupación</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-sinsat-occupation">
                                <SelectValue placeholder="Seleccionar" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="empleado">Empleado</SelectItem>
                              <SelectItem value="independiente">Independiente</SelectItem>
                              <SelectItem value="empresario">Empresario</SelectItem>
                              <SelectItem value="pensionado">Pensionado</SelectItem>
                              <SelectItem value="estudiante">Estudiante</SelectItem>
                              <SelectItem value="ama-casa">Ama de casa</SelectItem>
                              <SelectItem value="otro">Otro</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  {/* Datos Básicos específicos para Sin SAT */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="estadoCivil"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Estado Civil</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-sinsat-marital-status">
                                <SelectValue placeholder="Seleccionar" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="soltero">Soltero(a)</SelectItem>
                              <SelectItem value="casado">Casado(a)</SelectItem>
                              <SelectItem value="divorciado">Divorciado(a)</SelectItem>
                              <SelectItem value="viudo">Viudo(a)</SelectItem>
                              <SelectItem value="union_libre">Unión Libre</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="dependientesEconomicos"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Número de Dependientes Económicos</FormLabel>
                          <FormControl>
                            <Input 
                              type="number"
                              min="0"
                              placeholder="0"
                              {...field}
                              onChange={(e) => field.onChange(e.target.value)}
                              value={field.value ?? ''}
                              data-testid="input-sinsat-dependents"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="nivelEducativo"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nivel De Educación</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-sinsat-education">
                                <SelectValue placeholder="Seleccionar" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="primaria">Primaria</SelectItem>
                              <SelectItem value="secundaria">Secundaria</SelectItem>
                              <SelectItem value="preparatoria">Preparatoria</SelectItem>
                              <SelectItem value="tecnico">Técnico</SelectItem>
                              <SelectItem value="licenciatura">Licenciatura</SelectItem>
                              <SelectItem value="posgrado">Posgrado</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="tipoVivienda"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Tipo de Vivienda</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-sinsat-housing">
                                <SelectValue placeholder="Seleccionar" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="propia">Propia</SelectItem>
                              <SelectItem value="rentada">Rentada</SelectItem>
                              <SelectItem value="familiar">Familiar</SelectItem>
                              <SelectItem value="hipotecada">Hipotecada</SelectItem>
                              <SelectItem value="otro">Otro</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="nombreComercial"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nombre Comercial</FormLabel>
                          <FormControl>
                            <Input placeholder="Nombre del negocio" {...field} value={field.value || ''} data-testid="input-sinsat-business-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="industry"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Giro Comercial</FormLabel>
                          <FormControl>
                            <Input placeholder="Ej. Comercio, Servicios" {...field} value={field.value || ''} data-testid="input-sinsat-industry" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <FormField
                    control={form.control}
                    name="puesto"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Puesto</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="Ej. Gerente, Vendedor, Contador, Propietario"
                            {...field}
                            value={field.value ?? ''}
                            data-testid="input-sinsat-position"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  {/* Dirección del Negocio */}
                  <div className="space-y-4 border-t pt-4">
                    <h3 className="text-lg font-medium">Dirección del Negocio</h3>
                    
                    <FormField
                      control={form.control}
                      name="direccionNegocioAplica"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>¿Aplica dirección de negocio?</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-sinsat-business-address-applies">
                                <SelectValue placeholder="Seleccionar" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="si">Sí</SelectItem>
                              <SelectItem value="no">No</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    {form.watch("direccionNegocioAplica") === "si" && (
                      <div className="space-y-4">
                        <FormField
                          control={form.control}
                          name="esMismaDireccionNegocio"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>¿Es la misma dirección personal?</FormLabel>
                              <Select 
                                onValueChange={(value) => {
                                  field.onChange(value);
                                  if (value === "si") {
                                    // Copiar datos de dirección personal a negocio
                                    const personalStreet = form.getValues("street");
                                    const personalNumber = form.getValues("number");
                                    const personalInterior = form.getValues("interior");
                                    const personalPostalCode = form.getValues("postalCode");
                                    const personalState = form.getValues("state");
                                    
                                    form.setValue("calleNegocio", personalStreet || "");
                                    form.setValue("numeroNegocio", personalNumber || "");
                                    form.setValue("interiorNegocio", personalInterior || "");
                                    form.setValue("codigoPostalNegocio", personalPostalCode || "");
                                    form.setValue("estadoNegocio", personalState || "");
                                  }
                                }}
                                value={field.value || ""}
                              >
                                <FormControl>
                                  <SelectTrigger data-testid="select-sinsat-same-address">
                                    <SelectValue placeholder="Seleccionar" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="si">Sí</SelectItem>
                                  <SelectItem value="no">No</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        {form.watch("esMismaDireccionNegocio") === "no" && (
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <FormField
                                control={form.control}
                                name="calleNegocio"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Calle del Negocio</FormLabel>
                                    <FormControl>
                                      <Input 
                                        placeholder="Nombre de la calle"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-sinsat-business-street"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              
                              <FormField
                                control={form.control}
                                name="numeroNegocio"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Número del Negocio</FormLabel>
                                    <FormControl>
                                      <Input 
                                        placeholder="123"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-sinsat-business-number"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              <FormField
                                control={form.control}
                                name="interiorNegocio"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Interior (Opcional)</FormLabel>
                                    <FormControl>
                                      <Input 
                                        placeholder="Local 1, Piso 2"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-sinsat-business-interior"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              
                              <FormField
                                control={form.control}
                                name="codigoPostalNegocio"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Código Postal *</FormLabel>
                                    <FormControl>
                                      <Input 
                                        placeholder="12345"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-sinsat-business-postal"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              
                              <FormField
                                control={form.control}
                                name="estadoNegocio"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Estado</FormLabel>
                                    <FormControl>
                                      <Input 
                                        placeholder="Estado"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-sinsat-business-state"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </TabsContent>
                
                <TabsContent value="persona_moral" className="space-y-4">
                  <FormField
                    control={form.control}
                    name="businessName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Razón Social *</FormLabel>
                        <FormControl>
                          <Input placeholder="Razón Social de la empresa" {...field} value={field.value || ''} data-testid="input-business-name" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="industry"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Giro/Industria *</FormLabel>
                          <FormControl>
                            <Input placeholder="Ej. Comercio, Manufactura" {...field} value={field.value || ''} data-testid="input-industry" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="yearsInBusiness"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Años en el Negocio *</FormLabel>
                          <FormControl>
                            <Input 
                              type="number"
                              min="0"
                              placeholder="5"
                              {...field}
                              onChange={(e) => field.onChange(e.target.value===""?undefined:Number(e.target.value))}
                              value={field.value ?? ''}
                              data-testid="input-years-business"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  {/* Nivel de Educación Accionista / Dueño - Solo para Persona Moral */}
                  <FormField
                    control={form.control}
                    name="nivelEducacionAccionista"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nivel de Educación Accionista / Dueño</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-shareholder-education">
                              <SelectValue placeholder="Seleccionar" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="primaria">Primaria</SelectItem>
                            <SelectItem value="secundaria">Secundaria</SelectItem>
                            <SelectItem value="preparatoria">Preparatoria</SelectItem>
                            <SelectItem value="tecnico">Técnico</SelectItem>
                            <SelectItem value="licenciatura">Licenciatura</SelectItem>
                            <SelectItem value="posgrado">Posgrado</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </TabsContent>
                
                <TabsContent value="fisica_empresarial" className="space-y-4">
                  <FormField control={form.control} name="yearsInBusiness" render={({field})=><FormItem><FormLabel>Antigüedad del negocio (años) *</FormLabel><FormControl><Input type="number" min={0} max={150} value={field.value??""} onChange={e=>field.onChange(e.target.value===""?undefined:Number(e.target.value))}/></FormControl><FormMessage/></FormItem>}/>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nombre(s) *</FormLabel>
                          <FormControl>
                            <Input placeholder="Nombre(s)" {...field} value={field.value || ''} data-testid="input-first-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Apellidos *</FormLabel>
                          <FormControl>
                            <Input placeholder="Apellidos" {...field} value={field.value || ''} data-testid="input-last-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <FormField
                    control={form.control}
                    name="businessName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Actividad Empresarial</FormLabel>
                        <FormControl>
                          <Input placeholder="Descripción de la actividad empresarial" {...field} value={field.value || ''} data-testid="input-business-activity" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="curp"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>CURP *</FormLabel>
                          <FormControl>
                            <Input placeholder="CURP" {...field} value={field.value || ''} data-testid="input-curp" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="industry"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Giro Profesional *</FormLabel>
                          <FormControl>
                            <Input placeholder="Ej. Consultoría, Servicios" {...field} value={field.value || ''} data-testid="input-industry" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  {/* Estado Civil - Solo para PFAE */}
                  <FormField
                    control={form.control}
                    name="estadoCivil"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Estado Civil</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-pfae-marital-status">
                              <SelectValue placeholder="Seleccionar" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="soltero">Soltero</SelectItem>
                            <SelectItem value="casado">Casado</SelectItem>
                            <SelectItem value="union-libre">Unión libre</SelectItem>
                            <SelectItem value="divorciado">Divorciado</SelectItem>
                            <SelectItem value="viudo">Viudo</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </TabsContent>
              </Tabs>
            </div>
            
            {/* Perfilamiento Tab */}
            <div className="space-y-6">
              <Accordion type="multiple" value={openSections} onValueChange={onPublicSubmit ? setOpenSections : (values)=>{if(values.length)setOpenSections(values);}} className="space-y-3">
                <AccordionItem value="datos-basicos" className="rounded-lg border border-border bg-card px-4 sm:px-5" data-testid="profile-section-basics" hidden={!onPublicSubmit && !openSections.includes("datos-basicos")}>
                  <AccordionTrigger className="text-left hover:no-underline gap-3">
                    <span className="space-y-1">
                      <span className="flex items-center gap-2 font-semibold"><User className="h-4 w-4 text-primary" /> Datos del cliente y contacto</span>
                      <span className="block text-xs font-normal text-muted-foreground">Domicilio, RFC y datos de contacto</span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-4">
                  {/* Alerta Inteligente de Check-Duplicates y Gobernanza Comercial */}
                  <CommercialDuplicateAlert result={duplicateCheckResult} className="mb-2" />

                  {/* RFC and Phone fields */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {clientType !== "sin_sat" && (
                      <FormField
                        control={form.control}
                        name="rfc"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>RFC *</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="RFC"
                                {...field}
                                value={field.value || ""}
                                onBlur={() => {
                                  field.onBlur();
                                  runDuplicateCheck();
                                }}
                                data-testid="input-rfc"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    <FormField
                      control={form.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Teléfono *</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="+52 55 1234 5678"
                              {...field}
                              value={field.value || ""}
                              onBlur={() => {
                                field.onBlur();
                                runDuplicateCheck();
                              }}
                              data-testid="input-phone"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email *</FormLabel>
                        <FormControl>
                          <Input
                            type="email"
                            placeholder="correo@ejemplo.com"
                            {...field}
                            value={field.value || ""}
                            onBlur={() => {
                              field.onBlur();
                              runDuplicateCheck();
                            }}
                            data-testid="input-email"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  {clientType === "persona_moral" && (
                    <section className="rounded-lg border border-blue-200 bg-blue-50/40 p-4 space-y-3">
                      <h3 className="text-sm font-semibold">Representante que puede autorizar compartir el expediente</h3>
                      <p className="text-xs text-muted-foreground">
                        Para solicitar autorización a una financiera, registraremos al representante
                        legal de la empresa. Recibirá su propio enlace y código OTP por correo.
                        Los datos de identificación se requieren en el alta; el consentimiento de envío se solicita posteriormente.
                      </p>
                      <label className="block text-sm font-medium" htmlFor="client-legal-rep-name">
                        Nombre completo del representante
                      </label>
                      <Input id="client-legal-rep-name" value={clientRepresentativeName}
                        onChange={e=>setClientRepresentativeName(e.target.value)}
                        placeholder="Nombre y apellidos" data-testid="client-legal-representative-name" />
                      <label className="block text-sm font-medium" htmlFor="client-legal-rep-email">
                        Correo propio del representante
                      </label>
                      <Input id="client-legal-rep-email" type="email" value={clientRepresentativeEmail}
                        onChange={e=>setClientRepresentativeEmail(e.target.value)}
                        placeholder="representante@empresa.com"
                        data-testid="client-legal-representative-email" />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{[["rfc","RFC *"],["curp","CURP *"],["street","Calle (domicilio personal) *"],["number","Número exterior *"],["interior","Interior (opcional)"],["postalCode","Código postal *"]].map(([k,label])=><label key={k} className="text-sm">{label}<Input value={repDetails[k]||""} onChange={e=>setRepDetails((p:any)=>({...p,[k]:e.target.value}))}/></label>)}</div>
                      <h3 className="text-sm font-semibold">Accionista principal</h3><label className="flex gap-2 text-sm"><input type="checkbox" checked={sameShareholder} onChange={e=>setSameShareholder(e.target.checked)}/>Es el representante legal</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{[...(!sameShareholder?[["name","Nombre completo *"],["rfc","RFC *"],["curp","CURP *"]]:[]),["percentage","Participación accionaria (%) *"]].map(([k,label])=><label key={k} className="text-sm">{label}<Input value={shareholder[k]||""} onChange={e=>setShareholder((p:any)=>({...p,[k]:e.target.value}))}/></label>)}</div>
                    </section>
                  )}

                  <p className="text-sm font-medium">{clientType==="persona_moral"?"Domicilio operativo":"Domicilio personal"}</p>
                  {/* Dirección separada en campos */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="street"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Calle *</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="Nombre de la calle"
                              {...field}
                              value={field.value || ''}
                              data-testid="input-street"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="number"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Número exterior *</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="123"
                              {...field}
                              value={field.value || ''}
                              data-testid="input-number"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <FormField
                      control={form.control}
                      name="interior"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Interior (Opcional)</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="Apt 101, Piso 2"
                              {...field}
                              value={field.value || ''}
                              data-testid="input-interior"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="postalCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Código Postal *</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="12345"
                              {...field}
                              value={field.value || ''}
                              data-testid="input-postal-code"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="state"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Estado</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="Ciudad de México"
                              {...field}
                              value={field.value || ''}
                              data-testid="input-state"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  {clientType==="fisica_empresarial"&&<section className="space-y-2"><FormField control={form.control} name="esMismaDireccionNegocio" render={({field})=><FormItem><label className="flex gap-2 text-sm"><input type="checkbox" checked={field.value==="si"} onChange={e=>field.onChange(e.target.checked?"si":"no")}/>Domicilio operativo igual al personal</label><FormMessage/></FormItem>}/>{form.watch("esMismaDireccionNegocio")!=="si"&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{([{key:"calleNegocio",label:"Calle del negocio *"},{key:"numeroNegocio",label:"Número exterior *"},{key:"interiorNegocio",label:"Interior (opcional)"},{key:"codigoPostalNegocio",label:"Código postal operativo *"}] as const).map(({key,label})=><FormField key={key} control={form.control} name={key} render={({field})=><FormItem><FormLabel>{label}</FormLabel><FormControl><Input {...field} value={field.value||""}/></FormControl><FormMessage/></FormItem>}/>)}</div>}</section>}
                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Notas</FormLabel>
                        <FormControl>
                          <Textarea 
                            placeholder="Notas adicionales..."
                            className="min-h-[80px]"
                            {...field}
                            value={field.value || ''}
                            data-testid="input-notes"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="perfilamiento" className="rounded-lg border border-border bg-card px-4 sm:px-5" data-testid="profile-section-financial" hidden={!onPublicSubmit && !openSections.includes("perfilamiento")}>
                  <AccordionTrigger className="text-left hover:no-underline gap-3">
                    <span className="space-y-1">
                      <span className="flex items-center gap-2 font-semibold"><TrendingUp className="h-4 w-4 text-primary" /> Información financiera y perfilamiento</span>
                      <span className="block text-xs font-normal text-muted-foreground">Ingresos, créditos, buró, garantías y otros datos que pueden mejorar el matching</span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-6">
                  <Card className="border-primary/20">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <i className="fas fa-user-chart text-primary"></i>
                        Perfil del Cliente
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6 p-3 sm:p-6">
                      {!onPublicSubmit && <div className="space-y-2"><nav id="financial-step-navigation" aria-label="Información financiera" className="grid grid-cols-4 gap-1 rounded-lg border bg-background p-1">{financialSections.map(s=><Button key={s.id} type="button" variant={financialSection===s.id?"default":"ghost"} aria-pressed={financialSection===s.id} data-testid={"financial-tab-"+s.id} className="min-h-11 min-w-0 px-1 whitespace-normal text-[11px] sm:text-sm" onClick={()=>goSection("perfilamiento",s.id)}>{s.label}</Button>)}</nav><p className="text-xs text-muted-foreground">Completa lo que conozcas. Puedes cambiar de sección sin perder tus respuestas.</p></div>}
                      {/* Campos específicos de perfilamiento para Persona Física */}
                      {clientType === "fisica" && (
                        <>
                          <div className="mt-2 pt-4 border-t border-primary/20">
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "income"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="income">
                            {/* Rango anual orientativo: no sustituye ingreso mensual verificado. */}
                            <FormField
                              control={form.control}
                              name="ingresoAnual"
                              render={({ field }) => (
                                <FormItem className="mb-5">
                                  <FormLabel>Rango de Ingresos Anuales (MXN)</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pf-annual-income">
                                        <SelectValue placeholder="Seleccionar / Por confirmar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                                                          {ANNUAL_INCOME_OPTIONS.fisica.map(option => (
                                                                            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                                                          ))}
                                                                          {field.value && !ANNUAL_INCOME_OPTIONS.fisica.some(option => option.value === field.value) && (
                                                                            <SelectItem value={field.value}>{getAnnualIncomeLabel(field.value)} (rango anterior)</SelectItem>
                                                                          )}
                                                                        </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                            {/* Ingreso mensual promedio con subcampos */}
                            <div className="space-y-4 mb-6">
                              <h3 className="text-lg font-semibold text-primary">Ingreso Mensual Promedio (últimos 6 meses)</h3>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                  control={form.control}
                                  name="ingresoMensualPromedioComprobables"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Comprobables</FormLabel>
                                      <FormControl>
                                        <CurrencyInput
                                          value={field.value || ''}
                                          onChange={(formatted, raw) => field.onChange(raw)}
                                          placeholder="Ingresa el monto comprobable"
                                          data-testid="input-fisica-income-provable"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                
                                <FormField
                                  control={form.control}
                                  name="ingresoMensualPromedioNoComprobables"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>No Comprobables</FormLabel>
                                      <FormControl>
                                        <CurrencyInput
                                          value={field.value || ''}
                                          onChange={(formatted, raw) => field.onChange(raw)}
                                          placeholder="Ingresa el monto no comprobable"
                                          data-testid="input-fisica-income-non-provable"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            </div>

                            {/* Gastos fijos mensuales promedio */}
                            <FormField
                              control={form.control}
                              name="gastosFijosMensualesPromedio"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Gastos Fijos Mensuales Promedio (últimos 6 meses)</FormLabel>
                                  <FormControl>
                                    <CurrencyInput
                                      value={field.value || ''}
                                      onChange={(formatted, raw) => field.onChange(raw)}
                                      placeholder="Ingresa el monto de gastos fijos"
                                      data-testid="input-fisica-fixed-expenses"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "bureau"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="bureau">
                            {/* Buró de Crédito Persona Física */}
                            <FormField
                              control={form.control}
                              name="buroPersonaFisica"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Buró de Crédito Persona Física</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-fisica-credit-bureau">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="no-disponible">No lo conozco</SelectItem>
                                      <SelectItem value="alto-694-760">Alto 694-760</SelectItem>
                                      <SelectItem value="bueno-592-693">Bueno 592-693</SelectItem>
                                      <SelectItem value="medio-524-591">Medio 524-591</SelectItem>
                                      <SelectItem value="bajo-490-523">Bajo 490-523</SelectItem>
                                      <SelectItem value="malo-456-489">Malo 456-489</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Atrasos, Deudas, Quitas en Buró */}
                            <FormField
                              control={form.control}
                              name="atrasosDeudasBuro"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Atrasos, Deudas, Quitas en Buró?</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-fisica-bureau-delays">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campo condicional para detalles de atrasos */}
                            {form.watch("atrasosDeudasBuro") === "si" && (
                              <FormField
                                control={form.control}
                                name="atrasosDeudasBuroDetalles"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Detalles de Atrasos, Deudas, Quitas</FormLabel>
                                    <FormControl>
                                      <Textarea 
                                        placeholder="Describir detalles..."
                                        className="min-h-[80px]"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-fisica-delays-details"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "guarantees"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="guarantees">
                            {/* Cuenta con Garantía */}
                            <FormField
                              control={form.control}
                              name="cuentaConGarantiaFisica"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Cuenta con Garantía</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-fisica-guarantee">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="sin-garantia">Sin Garantía</SelectItem>
                                      <SelectItem value="prendaria">Prendaria</SelectItem>
                                      <SelectItem value="hipotecaria">Hipotecaria / Inmuebles</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campos condicionales para garantía prendaria */}
                            {form.watch("cuentaConGarantiaFisica") === "prendaria" && (
                              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 p-4 border rounded-lg bg-gray-50">
                                <h4 className="col-span-full font-semibold text-gray-800">Detalles Garantía Prendaria</h4>
                                <FormField
                                  control={form.control}
                                  name="garantiaFisicaDetalles.tipo"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Tipo</FormLabel>
                                      <Select onValueChange={field.onChange} value={field.value || ""}>
                                        <FormControl>
                                          <SelectTrigger data-testid="select-fisica-prendaria-type">
                                            <SelectValue placeholder="Seleccionar" />
                                          </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                          <SelectItem value="vehiculos">Vehículos</SelectItem>
                                          <SelectItem value="maquinaria">Maquinaria</SelectItem>
                                          <SelectItem value="otros">Otros</SelectItem>
                                        </SelectContent>
                                      </Select>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="garantiaFisicaDetalles.valor"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Valor</FormLabel>
                                      <FormControl>
                                        <CurrencyInput
                                          value={field.value || ''}
                                          onChange={(formatted, raw) => field.onChange(raw)}
                                          placeholder="Ingresa el valor"
                                          data-testid="input-fisica-prendaria-value"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="garantiaFisicaDetalles.ano"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Año</FormLabel>
                                      <FormControl>
                                        <Input 
                                          placeholder="2020"
                                          {...field}
                                          value={field.value || ''}
                                          data-testid="input-fisica-prendaria-year"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            )}

                            {/* Campos condicionales para garantía hipotecaria */}
                            {form.watch("cuentaConGarantiaFisica") === "hipotecaria" && (
                              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 p-4 border rounded-lg bg-gray-50">
                                <h4 className="col-span-full font-semibold text-gray-800">Detalles Garantía Hipotecaria / Inmuebles</h4>
                                <FormField
                                  control={form.control}
                                  name="garantiaFisicaDetalles.tipoInmueble"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Tipo de Inmueble</FormLabel>
                                      <Select onValueChange={field.onChange} value={field.value || ""}>
                                        <FormControl>
                                          <SelectTrigger data-testid="select-fisica-hipotecaria-type">
                                            <SelectValue placeholder="Seleccionar" />
                                          </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                          <SelectItem value="oficina">Oficina</SelectItem>
                                          <SelectItem value="departamento">Departamento</SelectItem>
                                          <SelectItem value="casa">Casa</SelectItem>
                                          <SelectItem value="bodega">Bodega</SelectItem>
                                          <SelectItem value="terreno">Terreno</SelectItem>
                                          <SelectItem value="otro">Otro</SelectItem>
                                        </SelectContent>
                                      </Select>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="garantiaFisicaDetalles.valor"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Valor</FormLabel>
                                      <FormControl>
                                        <CurrencyInput
                                          value={field.value || ''}
                                          onChange={(formatted, raw) => field.onChange(raw)}
                                          placeholder="Ingresa el valor"
                                          data-testid="input-fisica-hipotecaria-value"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="garantiaFisicaDetalles.ubicacion"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Ubicación</FormLabel>
                                      <FormControl>
                                        <Input 
                                          placeholder="Ciudad, Estado"
                                          {...field}
                                          value={field.value || ''}
                                          data-testid="input-fisica-hipotecaria-location"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="garantiaFisicaDetalles.situacionLegal"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Situación Legal</FormLabel>
                                      <FormControl>
                                        <Input 
                                          placeholder="En regla, Con gravamen, etc."
                                          {...field}
                                          value={field.value || ''}
                                          data-testid="input-fisica-hipotecaria-legal"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            )}

                            {/* Tiene Aval u Obligado Solidario */}
                            <FormField
                              control={form.control}
                              name="tieneAvalObligadoSolidarioFisica"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Tiene Aval u Obligado Solidario (en caso de ser necesario)</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-fisica-guarantor">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "credits"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="credits">
                            {/* Créditos vigentes */}
                            <FormField
                              control={form.control}
                              name="creditosVigentes"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Créditos Vigentes *</FormLabel>
                                  <Select 
                                    onValueChange={(val) => {
                                      field.onChange(val);
                                    }} 
                                    value={field.value || ""}
                                  >
                                    <FormControl>
                                      <SelectTrigger data-testid="select-fisica-active-credits">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campos condicionales para créditos vigentes */}
                            {client?.id && form.watch("creditosVigentes") === "si" && (
                              <div className="mt-4 space-y-4">
                                <h4 className="text-md font-medium">Detalles de Créditos Vigentes</h4>
                                 {creditFields.map((field, index) => (
                                  <div key={field.id} className="border border-blue-100 bg-blue-50/20 p-4 rounded-lg space-y-4 relative">
                                    <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                                      <span className="text-sm font-semibold text-primary">Crédito #{index + 1}</span>
                                      <button
                                        type="button"
                                        onClick={() => removeCredit(index)}
                                        className="text-xs text-red-600 hover:text-red-800 hover:bg-red-50 px-2 py-1 rounded border border-red-200 transition-colors flex items-center gap-1 font-medium"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 text-red-600" />
                                        Eliminar
                                      </button>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.tipo`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Tipo *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                placeholder="Hipotecario, Automotriz, Personal, etc."
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-fisica-credit-type-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.institucion`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Institución *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                placeholder="Banco, Financiera, etc."
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-fisica-credit-institution-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.saldoOriginal`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Saldo Original *</FormLabel>
                                            <FormControl>
                                              <CurrencyInput
                                                value={field.value || ''}
                                                onChange={(formatted, raw) => field.onChange(raw)}
                                                placeholder="Ingresa el saldo original"
                                                data-testid={`input-fisica-credit-original-balance-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                    </div>
                                    
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.saldo`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Saldo Actual *</FormLabel>
                                            <FormControl>
                                              <CurrencyInput
                                                value={field.value || ''}
                                                onChange={(formatted, raw) => field.onChange(raw)}
                                                placeholder="Ingresa el saldo actual"
                                                data-testid={`input-fisica-credit-current-balance-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.fechaInicio`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Fecha Inicio *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                type="date"
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-fisica-credit-start-date-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.fechaTermino`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Fecha Término *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                type="date"
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-fisica-credit-end-date-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                    </div>
                                  </div>
                                ))}
                                
                                <div className="flex items-center justify-between pt-2">
                                    <p className="text-xs text-muted-foreground">
                                      * Recuerda hacer clic en <strong>{onPublicSubmit ? (submitLabel || "Enviar mi información") : client ? "Actualizar Cliente" : "Crear Cliente"}</strong> al final del formulario para guardar los cambios.
                                    </p>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => appendCredit({ tipo: "", saldoOriginal: "", saldo: "", institucion: "", fechaInicio: "", fechaTermino: "" })}
                                      className="text-primary border-primary hover:bg-primary hover:text-white transition-colors"
                                      data-testid="button-fisica-add-credit"
                                    >
                                      <Plus className="w-4 h-4 mr-1" />
                                      Agregar otro crédito
                                    </Button>
                                  </div>
                              </div>
                            )}

                            {/* Observaciones Adicionales */}
                            <FormField
                              control={form.control}
                              name="observacionesAdicionalesFisica"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Observaciones Adicionales</FormLabel>
                                  <FormControl>
                                    <Textarea 
                                      placeholder="Observaciones adicionales..."
                                      className="min-h-[100px]"
                                      {...field}
                                      value={field.value || ''}
                                      data-testid="input-fisica-additional-observations"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                          </div>
                        </>
                      )}

                      {/* Campos específicos para Sin SAT */}
                      {clientType === "sin_sat" && (
                        <>
                          <div className="mt-8 pt-6 border-t border-primary/20">
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "income"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="income">
                            {/* Rango anual orientativo: no sustituye ingreso mensual verificado. */}
                            <FormField
                              control={form.control}
                              name="ingresoAnual"
                              render={({ field }) => (
                                <FormItem className="mb-5">
                                  <FormLabel>Rango de Ingresos Anuales (MXN)</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-sinsat-annual-income">
                                        <SelectValue placeholder="Seleccionar / Por confirmar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                                                          {ANNUAL_INCOME_OPTIONS.sin_sat.map(option => (
                                                                            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                                                          ))}
                                                                          {field.value && !ANNUAL_INCOME_OPTIONS.sin_sat.some(option => option.value === field.value) && (
                                                                            <SelectItem value={field.value}>{getAnnualIncomeLabel(field.value)} (rango anterior)</SelectItem>
                                                                          )}
                                                                        </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                            {/* Ingresos Mensuales Comprobables y No Comprobables */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                              <FormField
                                control={form.control}
                                name="ingresoMensualPromedioComprobablesSinSat"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Ingreso Mensual Promedio Comprobables (últimos 6 meses)</FormLabel>
                                    <FormControl>
                                      <CurrencyInput
                                        value={field.value || ''}
                                        onChange={(formatted, raw) => field.onChange(raw)}
                                        placeholder="Ingresa el monto comprobable"
                                        data-testid="input-sinsat-provable-income"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              
                              <FormField
                                control={form.control}
                                name="ingresoMensualPromedioNoComprobablesSinSat"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Ingreso Mensual Promedio No Comprobables (últimos 6 meses)</FormLabel>
                                    <FormControl>
                                      <CurrencyInput
                                        value={field.value || ''}
                                        onChange={(formatted, raw) => field.onChange(raw)}
                                        placeholder="Ingresa el monto no comprobable"
                                        data-testid="input-sinsat-unprovable-income"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </div>

                            {/* Gastos Fijos Mensuales */}
                            <FormField
                              control={form.control}
                              name="gastosFijosMensualesPromedioSinSat"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Gastos Fijos Mensuales Promedio (últimos 6 meses)</FormLabel>
                                  <FormControl>
                                    <CurrencyInput
                                      value={field.value || ''}
                                      onChange={(formatted, raw) => field.onChange(raw)}
                                      placeholder="Ingresa el monto de gastos fijos"
                                      data-testid="input-sinsat-fixed-expenses"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "bureau"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="bureau">
                            {/* Buró de Crédito Persona Física */}
                            <FormField
                              control={form.control}
                              name="buroPersonaFisicaSinSat"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Buró de Crédito Persona Física</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-sinsat-credit-bureau">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Scoring de Buró - Solo aparece si tiene buró */}
                            {form.watch("buroPersonaFisicaSinSat") === "si" && (
                              <FormField
                                control={form.control}
                                name="buroAccionistaPrincipal" // Reutilizamos este campo para el scoring
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Scoring en Buró de Crédito</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value || ""}>
                                      <FormControl>
                                        <SelectTrigger data-testid="select-sinsat-credit-scoring">
                                          <SelectValue placeholder="Seleccionar" />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        <SelectItem value="no-disponible">No lo conozco</SelectItem>
                                      <SelectItem value="alto-694-760">Alto 694-760</SelectItem>
                                        <SelectItem value="bueno-592-693">Bueno 592-693</SelectItem>
                                        <SelectItem value="medio-524-591">Medio 524-591</SelectItem>
                                        <SelectItem value="bajo-490-523">Bajo 490-523</SelectItem>
                                        <SelectItem value="malo-456-489">Malo 456-489</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}

                            {/* Atrasos, Deudas, Quitas en Buró */}
                            <FormField
                              control={form.control}
                              name="atrasosDeudasBuroSinSat"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Atrasos, Deudas, Quitas en Buró?</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-sinsat-bureau-issues">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campo condicional para detalles de atrasos */}
                            {form.watch("atrasosDeudasBuroSinSat") === "si" && (
                              <FormField
                                control={form.control}
                                name="atrasosDeudasBuroDetallesSinSat"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Detalle de Atrasos/Deudas</FormLabel>
                                    <FormControl>
                                      <Textarea 
                                        placeholder="Describa los atrasos, deudas o quitas..."
                                        className="min-h-[80px]"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-sinsat-bureau-issues-details"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "guarantees"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="guarantees">
                            {/* Cuenta con Garantía */}
                            <FormField
                              control={form.control}
                              name="cuentaConGarantiaSinSat"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Cuenta con Garantía</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-sinsat-guarantee-type">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="sin-garantia">Sin Garantía</SelectItem>
                                      <SelectItem value="prendaria">Prendaria (Vehículos, Maquinaria, etc.)</SelectItem>
                                      <SelectItem value="hipotecaria">Hipotecaria / Inmuebles</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Detalles de Garantía Prendaria */}
                            {form.watch("cuentaConGarantiaSinSat") === "prendaria" && (
                              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                                <FormField
                                  control={form.control}
                                  name="garantiaSinSatDetalles.tipo"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Tipo</FormLabel>
                                      <FormControl>
                                        <Input 
                                          placeholder="Vehículo, Maquinaria, etc."
                                          {...field}
                                          value={field.value || ''}
                                          data-testid="input-sinsat-collateral-type"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                
                                <FormField
                                  control={form.control}
                                  name="garantiaSinSatDetalles.valor"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Valor</FormLabel>
                                      <FormControl>
                                        <CurrencyInput
                                          value={field.value || ''}
                                          onChange={(formatted, raw) => field.onChange(raw)}
                                          placeholder="Ingresa el valor"
                                          data-testid="input-sinsat-collateral-value"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                
                                <FormField
                                  control={form.control}
                                  name="garantiaSinSatDetalles.ano"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Año</FormLabel>
                                      <FormControl>
                                        <Input 
                                          type="number"
                                          placeholder="2020"
                                          {...field}
                                          value={field.value || ''}
                                          data-testid="input-sinsat-collateral-year"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            )}

                            {/* Detalles de Garantía Hipotecaria */}
                            {form.watch("cuentaConGarantiaSinSat") === "hipotecaria" && (
                              <div className="mt-4 space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <FormField
                                    control={form.control}
                                    name="garantiaSinSatDetalles.tipoInmueble"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Tipo de Inmueble</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value || ""}>
                                          <FormControl>
                                            <SelectTrigger data-testid="select-sinsat-property-type">
                                              <SelectValue placeholder="Seleccionar" />
                                            </SelectTrigger>
                                          </FormControl>
                                          <SelectContent>
                                            <SelectItem value="oficina">Oficina</SelectItem>
                                            <SelectItem value="departamento">Departamento</SelectItem>
                                            <SelectItem value="casa">Casa</SelectItem>
                                            <SelectItem value="bodega">Bodega</SelectItem>
                                            <SelectItem value="terreno">Terreno</SelectItem>
                                            <SelectItem value="otro">Otro</SelectItem>
                                          </SelectContent>
                                        </Select>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                  
                                  <FormField
                                    control={form.control}
                                    name="garantiaSinSatDetalles.valorInmueble"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Valor</FormLabel>
                                        <FormControl>
                                          <CurrencyInput
                                            value={field.value || ''}
                                            onChange={(formatted, raw) => field.onChange(raw)}
                                            placeholder="Ingresa el valor"
                                            data-testid="input-sinsat-property-value"
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                </div>
                                
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <FormField
                                    control={form.control}
                                    name="garantiaSinSatDetalles.ubicacion"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Ubicación</FormLabel>
                                        <FormControl>
                                          <Input 
                                            placeholder="Ciudad, Estado"
                                            {...field}
                                            value={field.value || ''}
                                            data-testid="input-sinsat-property-location"
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                  
                                  <FormField
                                    control={form.control}
                                    name="garantiaSinSatDetalles.situacionLegal"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Situación Legal</FormLabel>
                                        <FormControl>
                                          <Input 
                                            placeholder="Escriturado, En trámite, etc."
                                            {...field}
                                            value={field.value || ''}
                                            data-testid="input-sinsat-property-legal-status"
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                </div>
                              </div>
                            )}

                            {/* Tiene Aval u Obligado Solidario */}
                            <FormField
                              control={form.control}
                              name="tieneAvalObligadoSolidarioSinSat"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Tiene Aval u Obligado Solidario (en caso de ser necesario)</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-sinsat-guarantor">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "credits"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="credits">
                            {/* Créditos Vigentes */}
                            <FormField
                              control={form.control}
                              name="creditosVigentes"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Créditos Vigentes *</FormLabel>
                                  <Select 
                                    onValueChange={(val) => {
                                      field.onChange(val);
                                    }} 
                                    value={field.value || ""}
                                  >
                                    <FormControl>
                                      <SelectTrigger data-testid="select-sinsat-active-credits">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Detalles de Créditos Vigentes */}
                            {client?.id && form.watch("creditosVigentes") === "si" && (
                              <div className="mt-4 space-y-4">
                                <h4 className="text-md font-medium">Detalles de Créditos Vigentes</h4>
                                {creditFields.map((field, index) => (
                                  <div key={field.id} className="border border-blue-100 bg-blue-50/20 p-4 rounded-lg space-y-4 relative">
                                    <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                                      <span className="text-sm font-semibold text-primary">Crédito #{index + 1}</span>
                                      <button
                                        type="button"
                                        onClick={() => removeCredit(index)}
                                        className="text-xs text-red-600 hover:text-red-800 hover:bg-red-50 px-2 py-1 rounded border border-red-200 transition-colors flex items-center gap-1 font-medium"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 text-red-600" />
                                        Eliminar
                                      </button>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.tipo`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Tipo *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                placeholder="Hipotecario, Automotriz, Personal, etc."
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-sinsat-credit-type-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.institucion`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Institución *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                placeholder="Banco, Financiera, etc."
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-sinsat-credit-institution-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.saldoOriginal`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Saldo Original *</FormLabel>
                                            <FormControl>
                                              <CurrencyInput
                                                value={field.value || ''}
                                                onChange={(formatted, raw) => field.onChange(raw)}
                                                placeholder="Ingresa el saldo original"
                                                data-testid={`input-sinsat-credit-original-balance-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                    </div>
                                    
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.saldo`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Saldo Actual *</FormLabel>
                                            <FormControl>
                                              <CurrencyInput
                                                value={field.value || ''}
                                                onChange={(formatted, raw) => field.onChange(raw)}
                                                placeholder="Ingresa el saldo actual"
                                                data-testid={`input-sinsat-credit-balance-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.fechaInicio`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Fecha Inicio *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                type="date"
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-sinsat-credit-start-date-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.fechaTermino`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Fecha Término *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                type="date"
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-sinsat-credit-end-date-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                    </div>
                                  </div>
                                ))}
                                
                                <div className="flex items-center justify-between pt-2">
                                  <p className="text-xs text-muted-foreground">
                                    * Recuerda hacer clic en <strong>{onPublicSubmit ? (submitLabel || "Enviar mi información") : client ? "Actualizar Cliente" : "Crear Cliente"}</strong> al final del formulario para guardar los cambios.
                                  </p>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => appendCredit({ tipo: "", saldoOriginal: "", saldo: "", institucion: "", fechaInicio: "", fechaTermino: "" })}
                                    className="text-primary border-primary hover:bg-primary hover:text-white transition-colors"
                                    data-testid="button-sinsat-add-credit"
                                  >
                                    <Plus className="w-4 h-4 mr-1" />
                                    Agregar otro crédito
                                  </Button>
                                </div>
                              </div>
                            )}

                            {/* Observaciones Adicionales */}
                            <FormField
                              control={form.control}
                              name="observacionesAdicionalesSinSat"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Observaciones Adicionales</FormLabel>
                                  <FormControl>
                                    <Textarea 
                                      placeholder="Observaciones adicionales..."
                                      className="min-h-[100px]"
                                      {...field}
                                      value={field.value || ''}
                                      data-testid="input-sinsat-additional-observations"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                          </div>
                        </>
                      )}

                      {/* Campos específicos para PFAE */}
                      {clientType === "fisica_empresarial" && (
                        <>
                          <div className="mt-8 pt-6 border-t border-primary/20">
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "income"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="income">
                            {/* Información Laboral */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                              <FormField
                                control={form.control}
                                name="puesto"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Puesto</FormLabel>
                                    <FormControl>
                                      <Input
                                        placeholder="Gerente, Director, etc."
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-pfae-position"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              
                              <FormField
                                control={form.control}
                                name="antiguedadLaboral"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Antigüedad Laboral</FormLabel>
                                    <FormControl>
                                      <Input
                                        placeholder="5 años, 2 años 6 meses, etc."
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-pfae-seniority"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              
                              <FormField
                                control={form.control}
                                name="sectoreEconomico"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Sector Económico</FormLabel>
                                    <FormControl>
                                      <Input
                                        placeholder="Comercio, Servicios, etc."
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-pfae-sector"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </div>
                            
                            {/* Ingreso mensual promedio con subcampos */}
                            <div className="space-y-4 mb-6">
                              <h3 className="text-lg font-semibold text-primary">Ingreso Mensual Promedio (últimos 6 meses)</h3>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                  control={form.control}
                                  name="ingresoMensualPromedioComprobables"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Comprobables</FormLabel>
                                      <FormControl>
                                        <CurrencyInput
                                          value={field.value || ''}
                                          onChange={(formatted, raw) => field.onChange(raw)}
                                          placeholder="Ingresa el monto comprobable"
                                          data-testid="input-pfae-income-provable"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                
                                <FormField
                                  control={form.control}
                                  name="ingresoMensualPromedioNoComprobables"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>No Comprobables</FormLabel>
                                      <FormControl>
                                        <CurrencyInput
                                          value={field.value || ''}
                                          onChange={(formatted, raw) => field.onChange(raw)}
                                          placeholder="Ingresa el monto no comprobable"
                                          data-testid="input-pfae-income-non-provable"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            </div>
                            
                            {/* Gastos Fijos Mensuales */}
                            <FormField
                              control={form.control}
                              name="gastosFijosMensualesPromedio"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Gastos Fijos Mensuales Promedio</FormLabel>
                                  <FormControl>
                                    <CurrencyInput
                                      value={field.value || ''}
                                      onChange={(formatted, raw) => field.onChange(raw)}
                                      placeholder="Ingresa los gastos fijos mensuales"
                                      data-testid="input-pfae-monthly-expenses"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Ingreso Anual */}
                            <FormField
                              control={form.control}
                              name="ingresoAnual"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Ingreso Anual</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-annual-income">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      {ANNUAL_INCOME_OPTIONS.fisica_empresarial.map(option => (
                                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                      ))}
                                      {field.value && !ANNUAL_INCOME_OPTIONS.fisica_empresarial.some(option => option.value === field.value) && (
                                        <SelectItem value={field.value}>{getAnnualIncomeLabel(field.value)} (rango anterior)</SelectItem>
                                      )}
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Participación de Ventas con Gobierno */}
                            <FormField
                              control={form.control}
                              name="participacionVentasGobierno"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Participación de Ventas con Gobierno</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-government-sales">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="0">0%</SelectItem>
                                      <SelectItem value="0-10">0% a 10%</SelectItem>
                                      <SelectItem value="11-20">11% a 20%</SelectItem>
                                      <SelectItem value="21-40">21% al 40%</SelectItem>
                                      <SelectItem value="arriba-40">Arriba del 40%</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Ventas con Terminal Bancaria */}
                            <FormField
                              control={form.control}
                              name="ventasTerminalBancaria"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Ventas con Terminal Bancaria (mensuales)</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-banking-terminal-sales">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="no">No</SelectItem>
                                      <SelectItem value="hasta-15000">Hasta $15,000</SelectItem>
                                      <SelectItem value="15000-30000">$15,000 a $30,000</SelectItem>
                                      <SelectItem value="30000-50000">$30,000 a $50,000</SelectItem>
                                      <SelectItem value="50000-100000">$50,000 a $100,000</SelectItem>
                                      <SelectItem value="mayores-100000">Mayores a $100,000</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "bureau"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="bureau">
                            {/* Buró de Crédito PFAE */}
                            <FormField
                              control={form.control}
                              name="buroPersonaFisica"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Buró de Crédito Persona Física</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-credit-bureau">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="no-disponible">No lo conozco</SelectItem>
                                      <SelectItem value="alto-694-760">Alto 694-760</SelectItem>
                                      <SelectItem value="bueno-592-693">Bueno 592-693</SelectItem>
                                      <SelectItem value="medio-524-591">Medio 524-591</SelectItem>
                                      <SelectItem value="bajo-490-523">Bajo 490-523</SelectItem>
                                      <SelectItem value="malo-456-489">Malo 456-489</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Atrasos en Deudas Buró */}
                            <FormField
                              control={form.control}
                              name="atrasosDeudasBuro"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Atrasos en Deudas Buró</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-bureau-issues">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">Sí</SelectItem>
                                      <SelectItem value="no">No</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campo condicional para detalles de atrasos */}
                            {form.watch("atrasosDeudasBuro") === "si" && (
                              <FormField
                                control={form.control}
                                name="atrasosDeudasBuroDetalles"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Detalles de Atrasos en Buró</FormLabel>
                                    <FormControl>
                                      <Textarea 
                                        placeholder="Describa los atrasos en el buró de crédito..."
                                        className="min-h-[80px]"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-pfae-bureau-issues-details"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "guarantees"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="guarantees">
                            {/* Cuenta con Garantía */}
                            <FormField
                              control={form.control}
                              name="garantia"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Cuenta con Garantía</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-guarantee-type">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="sin-garantia">Sin Garantía</SelectItem>
                                      <SelectItem value="prendaria">Prendaria</SelectItem>
                                      <SelectItem value="hipotecaria">Hipotecaria</SelectItem>
                                      <SelectItem value="otros">Otros</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campos condicionales para garantía */}
                            {form.watch("garantia") === "prendaria" && (
                              <div className="mt-4 bg-gray-50 p-4 rounded-lg space-y-4">
                                <h4 className="font-medium text-gray-700">Detalles de Garantía Prendaria - Vehículos, Maquinaria, etc.</h4>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  <FormField
                                    control={form.control}
                                    name="garantiaDetalles.tipo"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Tipo</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value || ""}>
                                          <FormControl>
                                            <SelectTrigger data-testid="select-pfae-prendaria-type">
                                              <SelectValue placeholder="Seleccionar" />
                                            </SelectTrigger>
                                          </FormControl>
                                          <SelectContent>
                                            <SelectItem value="vehiculos">Vehículos</SelectItem>
                                            <SelectItem value="maquinaria">Maquinaria</SelectItem>
                                            <SelectItem value="otros">Otros</SelectItem>
                                          </SelectContent>
                                        </Select>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                  <FormField
                                    control={form.control}
                                    name="garantiaDetalles.monto"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Valor</FormLabel>
                                        <FormControl>
                                          <CurrencyInput
                                            value={field.value || ''}
                                            onChange={(formatted, raw) => field.onChange(raw)}
                                            placeholder="Ingresa el valor"
                                            data-testid="input-pfae-prendaria-value"
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                  <FormField
                                    control={form.control}
                                    name="garantiaDetalles.ano"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Año</FormLabel>
                                        <FormControl>
                                          <Input
                                            placeholder="2018"
                                            {...field}
                                            value={field.value || ''}
                                            data-testid="input-pfae-prendaria-year"
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                </div>
                              </div>
                            )}

                            {form.watch("garantia") === "hipotecaria" && (
                              <div className="mt-4 bg-gray-50 p-4 rounded-lg space-y-4">
                                <h4 className="font-medium text-gray-700">Detalles de Garantía Hipotecaria / Inmuebles</h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <FormField
                                    control={form.control}
                                    name="garantiaDetalles.tipoInmueble"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Tipo de Inmueble</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value || ""}>
                                          <FormControl>
                                            <SelectTrigger data-testid="select-pfae-property-type">
                                              <SelectValue placeholder="Seleccionar" />
                                            </SelectTrigger>
                                          </FormControl>
                                          <SelectContent>
                                            <SelectItem value="oficina">Oficina</SelectItem>
                                            <SelectItem value="departamento">Departamento</SelectItem>
                                            <SelectItem value="casa">Casa</SelectItem>
                                            <SelectItem value="bodega">Bodega</SelectItem>
                                            <SelectItem value="terreno">Terreno</SelectItem>
                                            <SelectItem value="otro">Otro</SelectItem>
                                          </SelectContent>
                                        </Select>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                  <FormField
                                    control={form.control}
                                    name="garantiaDetalles.monto"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Valor</FormLabel>
                                        <FormControl>
                                          <CurrencyInput
                                            value={field.value || ''}
                                            onChange={(formatted, raw) => field.onChange(raw)}
                                            placeholder="Ingresa el valor"
                                            data-testid="input-pfae-property-value"
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                  <FormField
                                    control={form.control}
                                    name="garantiaDetalles.ubicacion"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Ubicación</FormLabel>
                                        <FormControl>
                                          <Input
                                            placeholder="Ciudad, Estado"
                                            {...field}
                                            value={field.value || ''}
                                            data-testid="input-pfae-property-location"
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                  <FormField
                                    control={form.control}
                                    name="garantiaDetalles.situacionLegal"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Situación Legal</FormLabel>
                                        <FormControl>
                                          <Input
                                            placeholder="Escriturado, En trámite, etc."
                                            {...field}
                                            value={field.value || ''}
                                            data-testid="input-pfae-property-legal"
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                </div>
                              </div>
                            )}

                            {form.watch("garantia") === "otros" && (
                              <div className="mt-4 bg-gray-50 p-4 rounded-lg">
                                <FormField
                                  control={form.control}
                                  name="garantiaDetalles.descripcion"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Descripción</FormLabel>
                                      <FormControl>
                                        <Input
                                          placeholder="Describe otros activos (Inventarios/otros activos)"
                                          {...field}
                                          value={field.value || ''}
                                          data-testid="input-pfae-other-guarantee"
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            )}

                            {/* Aval u Obligado Solidario */}
                            <FormField
                              control={form.control}
                              name="avalObligadoSolidario"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Tiene Aval u Obligado Solidario (en caso de ser necesario)</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-guarantor">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* SAT CIEC */}
                            <FormField
                              control={form.control}
                              name="satCiec"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Abierto a conectarse con SAT vía CIEC?</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-sat-ciec">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campo condicional para estados financieros */}

                              <FormField
                                control={form.control}
                                name="estadosFinancieros"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>¿Cuenta con Estados Financieros? *</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value || ""}>
                                      <FormControl>
                                        <SelectTrigger data-testid="select-pfae-financial-statements">
                                          <SelectValue placeholder="Seleccionar" />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        <SelectItem value="si">SI</SelectItem>
                                        <SelectItem value="no">NO</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />


                            {/* Opinión de Cumplimiento */}
                            <FormField
                              control={form.control}
                              name="opinionCumplimiento"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Opinión de Cumplimiento *</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-compliance-opinion">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="positiva">Positiva</SelectItem>
                                      <SelectItem value="negativa">Negativa</SelectItem>
                                      <SelectItem value="no-disponible">No la conozco</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campo condicional para detalles de opinión negativa */}
                            {form.watch("opinionCumplimiento") === "negativa" && (
                              <FormField
                                control={form.control}
                                name="opinionDetalles"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Detalle de Opinión Negativa</FormLabel>
                                    <FormControl>
                                      <Textarea 
                                        placeholder="Describa los detalles de la opinión negativa..."
                                        className="min-h-[80px]"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-pfae-compliance-details"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "credits"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="credits">
                            {/* Créditos Vigentes */}
                            <FormField
                              control={form.control}
                              name="creditosVigentes"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Créditos Vigentes *</FormLabel>
                                  <Select 
                                    onValueChange={(val) => {
                                      field.onChange(val);
                                    }} 
                                    value={field.value || ""}
                                  >
                                    <FormControl>
                                      <SelectTrigger data-testid="select-pfae-active-credits">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campos condicionales para créditos vigentes */}
                            {client?.id && form.watch("creditosVigentes") === "si" && (
                              <div className="mt-4 space-y-4">
                                <h4 className="text-md font-medium">Detalles de Créditos Vigentes</h4>
                                {creditFields.map((field, index) => (
                                  <div key={field.id} className="border border-blue-100 bg-blue-50/20 p-4 rounded-lg space-y-4 relative">
                                    <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                                      <span className="text-sm font-semibold text-primary">Crédito #{index + 1}</span>
                                      <button
                                        type="button"
                                        onClick={() => removeCredit(index)}
                                        className="text-xs text-red-600 hover:text-red-800 hover:bg-red-50 px-2 py-1 rounded border border-red-200 transition-colors flex items-center gap-1 font-medium"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 text-red-600" />
                                        Eliminar
                                      </button>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.tipo`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Tipo *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                placeholder="Hipotecario, Automotriz, Personal, etc."
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-pfae-credit-type-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.institucion`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Institución *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                placeholder="Banco, Financiera, etc."
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-pfae-credit-institution-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.saldoOriginal`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Saldo Original *</FormLabel>
                                            <FormControl>
                                              <CurrencyInput
                                                value={field.value || ''}
                                                onChange={(formatted, raw) => field.onChange(raw)}
                                                placeholder="Ingresa el saldo original"
                                                data-testid={`input-pfae-credit-original-balance-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                    </div>
                                    
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.saldo`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Saldo Actual *</FormLabel>
                                            <FormControl>
                                              <CurrencyInput
                                                value={field.value || ''}
                                                onChange={(formatted, raw) => field.onChange(raw)}
                                                placeholder="Ingresa el saldo actual"
                                                data-testid={`input-pfae-credit-balance-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.fechaInicio`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Fecha Inicio *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                type="date"
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-pfae-credit-start-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.fechaTermino`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Fecha Término *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                type="date"
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-pfae-credit-end-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                    </div>
                                  </div>
                                ))}
                                
                                <div className="flex items-center justify-between pt-2">
                                  <p className="text-xs text-muted-foreground">
                                    * Recuerda hacer clic en <strong>{onPublicSubmit ? (submitLabel || "Enviar mi información") : client ? "Actualizar Cliente" : "Crear Cliente"}</strong> al final del formulario para guardar los cambios.
                                  </p>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => appendCredit({ tipo: "", saldoOriginal: "", saldo: "", institucion: "", fechaInicio: "", fechaTermino: "" })}
                                    className="text-primary border-primary hover:bg-primary hover:text-white transition-colors"
                                    data-testid="button-pfae-add-credit"
                                  >
                                    <Plus className="w-4 h-4 mr-1" />
                                    Agregar otro crédito
                                  </Button>
                                </div>
                              </div>
                            )}

                            {/* Observaciones Adicionales */}
                            <FormField
                              control={form.control}
                              name="notes"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Observaciones Adicionales</FormLabel>
                                  <FormControl>
                                    <Textarea 
                                      placeholder="Comentarios adicionales sobre el perfil del cliente..."
                                      className="min-h-[80px]"
                                      {...field}
                                      value={field.value || ''}
                                      data-testid="input-pfae-profile-observations"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                          </div>
                        </>
                      )}

                      {/* Campos específicos para Persona Moral */}
                      {clientType === "persona_moral" && (
                        <>
                          <div className="mt-8 pt-6 border-t border-primary/20">
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "income"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="income">
                            {/* Ingresos y Egresos Mensuales */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                              <FormField
                                control={form.control}
                                name="ingresoMensualPromedio"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Ingreso Mensual Promedio (últimos 6 meses)</FormLabel>
                                    <FormControl>
                                      <CurrencyInput
                                        value={field.value || ''}
                                        onChange={(formatted, raw) => field.onChange(raw)}
                                        placeholder="Ingresa el monto mensual"
                                        data-testid="input-monthly-income-average"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              
                              <FormField
                                control={form.control}
                                name="egresoMensualPromedio"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Egreso Mensual Promedio (últimos 6 meses)</FormLabel>
                                    <FormControl>
                                      <CurrencyInput
                                        value={field.value || ''}
                                        onChange={(formatted, raw) => field.onChange(raw)}
                                        placeholder="Ingresa el monto de egresos"
                                        data-testid="input-monthly-expense-average"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </div>

                            {/* Ingreso Anual */}
                            <FormField
                              control={form.control}
                              name="ingresoAnual"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Ingreso Anual</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-annual-income">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      {ANNUAL_INCOME_OPTIONS.persona_moral.map(option => (
                                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                      ))}
                                      {field.value && !ANNUAL_INCOME_OPTIONS.persona_moral.some(option => option.value === field.value) && (
                                        <SelectItem value={field.value}>{getAnnualIncomeLabel(field.value)} (rango anterior)</SelectItem>
                                      )}
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Participación de Ventas con Gobierno */}
                            <FormField
                              control={form.control}
                              name="participacionVentasGobierno"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Participación de Ventas con Gobierno</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-government-sales">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="0">0%</SelectItem>
                                      <SelectItem value="menor-10">Menor a 10%</SelectItem>
                                      <SelectItem value="11-20">11% a 20%</SelectItem>
                                      <SelectItem value="21-40">21% al 40%</SelectItem>
                                      <SelectItem value="arriba-40">Arriba del 40%</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Ventas con Terminal Bancaria */}
                            <FormField
                              control={form.control}
                              name="ventasTerminalBancaria"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Ventas con Terminal Bancaria (mensuales)</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-banking-terminal-sales">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="no">No</SelectItem>
                                      <SelectItem value="hasta-50000">Hasta $50,000</SelectItem>
                                      <SelectItem value="50000-150000">$50,000 a $150,000</SelectItem>
                                      <SelectItem value="mayores-150000">Mayores a $150,000</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "bureau"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="bureau">
                            {/* Buró de Crédito */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                              <FormField
                                control={form.control}
                                name="buroAccionistaPrincipal"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Buró de Crédito Accionista Principal</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value || ""}>
                                      <FormControl>
                                        <SelectTrigger data-testid="select-shareholder-credit-bureau">
                                          <SelectValue placeholder="Seleccionar" />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        <SelectItem value="no-disponible">No lo conozco</SelectItem>
                                      <SelectItem value="alto-694-760">Alto 694-760</SelectItem>
                                        <SelectItem value="bueno-592-693">Bueno 592-693</SelectItem>
                                        <SelectItem value="medio-524-591">Medio 524-591</SelectItem>
                                        <SelectItem value="bajo-490-523">Bajo 490-523</SelectItem>
                                        <SelectItem value="malo-456-489">Malo 456-489</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              
                              <FormField
                                control={form.control}
                                name="buroEmpresa"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Buró de Crédito Empresa</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value || ""}>
                                      <FormControl>
                                        <SelectTrigger data-testid="select-company-credit-bureau">
                                          <SelectValue placeholder="Seleccionar" />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        <SelectItem value="no-disponible">No lo conozco</SelectItem>
                                        <SelectItem value="alto-310-400">Alto 310-400</SelectItem>
                                        <SelectItem value="bueno-250-309">Bueno 250-309</SelectItem>
                                        <SelectItem value="medio-230-249">Medio 230-249</SelectItem>
                                        <SelectItem value="bajo-220-229">Bajo 220-229</SelectItem>
                                        <SelectItem value="malo-100-219">Malo 100-219</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </div>

                            {/* Atrasos, Deudas, Quitas en Buró */}
                            <FormField
                              control={form.control}
                              name="atrasosDeudas"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Atrasos, Deudas, Quitas en Buró?</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-bureau-issues">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campo condicional para detalles de atrasos */}
                            {form.watch("atrasosDeudas") === "si" && (
                              <FormField
                                control={form.control}
                                name="atrasosDetalles"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Detalle de Atrasos/Deudas</FormLabel>
                                    <FormControl>
                                      <Textarea 
                                        placeholder="Describa los atrasos, deudas o quitas..."
                                        className="min-h-[80px]"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-bureau-issues-details"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "guarantees"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="guarantees">
                            {/* Cuenta con Garantía */}
                            <FormField
                              control={form.control}
                              name="garantia"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Cuenta con Garantía</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-guarantee-type">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="sin-garantia">Sin Garantía</SelectItem>
                                      <SelectItem value="prendaria">Prendaria</SelectItem>
                                      <SelectItem value="hipotecaria">Hipotecaria</SelectItem>
                                      <SelectItem value="otros">Otros</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campos condicionales para garantía */}
                            {form.watch("garantia") === "prendaria" && (
                              <div className="mt-4 bg-gray-50 p-4 rounded-lg space-y-4">
                                <h4 className="font-medium text-gray-700">Detalles de Garantía Prendaria</h4>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  <Input placeholder="Tipo (Vehículo, Maquinaria, etc.)" data-testid="input-prendaria-type" />
                                  <Input placeholder="Valor estimado" data-testid="input-prendaria-value" />
                                  <Input placeholder="Año" data-testid="input-prendaria-year" />
                                </div>
                              </div>
                            )}

                            {form.watch("garantia") === "hipotecaria" && (
                              <div className="mt-4 bg-gray-50 p-4 rounded-lg space-y-4">
                                <h4 className="font-medium text-gray-700">Detalles de Garantía Hipotecaria</h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <Select>
                                    <SelectTrigger data-testid="select-property-type">
                                      <SelectValue placeholder="Tipo de inmueble" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="oficina">Oficina</SelectItem>
                                      <SelectItem value="departamento">Departamento</SelectItem>
                                      <SelectItem value="casa">Casa</SelectItem>
                                      <SelectItem value="bodega">Bodega</SelectItem>
                                      <SelectItem value="terreno">Terreno</SelectItem>
                                      <SelectItem value="otro">Otro</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <Input placeholder="Valor estimado" data-testid="input-property-value" />
                                  <Input placeholder="Ubicación" data-testid="input-property-location" />
                                  <Input placeholder="Situación Legal" data-testid="input-property-legal" />
                                </div>
                              </div>
                            )}

                            {form.watch("garantia") === "otros" && (
                              <div className="mt-4 bg-gray-50 p-4 rounded-lg">
                                <Input placeholder="Describe otros activos (Inventarios, etc.)" data-testid="input-other-guarantee" />
                              </div>
                            )}

                            {/* Aval u Obligado Solidario */}
                            <FormField
                              control={form.control}
                              name="avalObligadoSolidario"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Tiene Aval u Obligado Solidario (en caso de ser necesario)</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-guarantor">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* SAT CIEC */}
                            <FormField
                              control={form.control}
                              name="satCiec"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Abierto a conectarse con SAT vía CIEC?</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-sat-ciec">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campo condicional para estados financieros */}

                              <FormField
                                control={form.control}
                                name="estadosFinancieros"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>¿Cuenta con Estados Financieros? *</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value || ""}>
                                      <FormControl>
                                        <SelectTrigger data-testid="select-financial-statements">
                                          <SelectValue placeholder="Seleccionar" />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        <SelectItem value="si">SI</SelectItem>
                                        <SelectItem value="no">NO</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />


                            {/* Opinión de Cumplimiento */}
                            <FormField
                              control={form.control}
                              name="opinionCumplimiento"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Opinión de Cumplimiento *</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value || ""}>
                                    <FormControl>
                                      <SelectTrigger data-testid="select-compliance-opinion">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="positiva">Positiva</SelectItem>
                                      <SelectItem value="negativa">Negativa</SelectItem>
                                      <SelectItem value="no-disponible">No la conozco</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campo condicional para detalles de opinión negativa */}
                            {form.watch("opinionCumplimiento") === "negativa" && (
                              <FormField
                                control={form.control}
                                name="opinionDetalles"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Detalle de Opinión Negativa</FormLabel>
                                    <FormControl>
                                      <Textarea 
                                        placeholder="Describa los detalles de la opinión negativa..."
                                        className="min-h-[80px]"
                                        {...field}
                                        value={field.value || ''}
                                        data-testid="input-compliance-details"
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}

                            </div>
                            <div hidden={!onPublicSubmit && financialSection !== "all" && financialSection !== "credits"} className={onPublicSubmit ? "contents" : "space-y-4"} data-financial-section="credits">
                            {/* Créditos Vigentes */}
                            <FormField
                              control={form.control}
                              name="creditosVigentes"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Créditos Vigentes *</FormLabel>
                                  <Select 
                                    onValueChange={(val) => {
                                      field.onChange(val);
                                    }} 
                                    value={field.value || ""}
                                  >
                                    <FormControl>
                                      <SelectTrigger data-testid="select-active-credits">
                                        <SelectValue placeholder="Seleccionar" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="si">SI</SelectItem>
                                      <SelectItem value="no">NO</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {/* Campos condicionales para créditos vigentes */}
                            {client?.id && form.watch("creditosVigentes") === "si" && (
                              <div className="mt-4 space-y-4">
                                <h4 className="text-md font-medium">Detalles de Créditos Vigentes</h4>
                                {creditFields.map((field, index) => (
                                  <div key={field.id} className="border border-blue-100 bg-blue-50/20 p-4 rounded-lg space-y-4 relative">
                                    <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                                      <span className="text-sm font-semibold text-primary">Crédito #{index + 1}</span>
                                      <button
                                        type="button"
                                        onClick={() => removeCredit(index)}
                                        className="text-xs text-red-600 hover:text-red-800 hover:bg-red-50 px-2 py-1 rounded border border-red-200 transition-colors flex items-center gap-1 font-medium"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 text-red-600" />
                                        Eliminar
                                      </button>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.tipo`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Tipo *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                placeholder="Hipotecario, Automotriz, Personal, etc."
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-moral-credit-type-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.institucion`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Institución *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                placeholder="Banco, Financiera, etc."
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-moral-credit-institution-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.saldoOriginal`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Saldo Original *</FormLabel>
                                            <FormControl>
                                              <CurrencyInput
                                                value={field.value || ''}
                                                onChange={(formatted, raw) => field.onChange(raw)}
                                                placeholder="Ingresa el saldo original"
                                                data-testid={`input-moral-credit-original-balance-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                    </div>
                                    
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.saldo`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Saldo Actual *</FormLabel>
                                            <FormControl>
                                              <CurrencyInput
                                                value={field.value || ''}
                                                onChange={(formatted, raw) => field.onChange(raw)}
                                                placeholder="Ingresa el saldo actual"
                                                data-testid={`input-moral-credit-balance-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.fechaInicio`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Fecha Inicio *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                type="date"
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-moral-credit-start-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      
                                      <FormField
                                        control={form.control}
                                        name={`creditosVigentesDetalles.${index}.fechaTermino`}
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormLabel>Fecha Término *</FormLabel>
                                            <FormControl>
                                              <Input 
                                                type="date"
                                                {...field}
                                                value={field.value || ''}
                                                data-testid={`input-moral-credit-end-${index}`}
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                    </div>
                                  </div>
                                ))}
                                
                                <div className="flex items-center justify-between pt-2">
                                  <p className="text-xs text-muted-foreground">
                                    * Recuerda hacer clic en <strong>{onPublicSubmit ? (submitLabel || "Enviar mi información") : client ? "Actualizar Cliente" : "Crear Cliente"}</strong> al final del formulario para guardar los cambios.
                                  </p>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => appendCredit({ tipo: "", saldoOriginal: "", saldo: "", institucion: "", fechaInicio: "", fechaTermino: "" })}
                                    className="text-primary border-primary hover:bg-primary hover:text-white transition-colors"
                                    data-testid="button-moral-add-credit"
                                  >
                                    <Plus className="w-4 h-4 mr-1" />
                                    Agregar otro crédito
                                  </Button>
                                </div>
                              </div>
                            )}

                            {/* Observaciones Adicionales - después de Créditos Vigentes */}
                            <FormField
                              control={form.control}
                              name="notes"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Observaciones Adicionales</FormLabel>
                                  <FormControl>
                                    <Textarea 
                                      placeholder="Comentarios adicionales sobre el perfil del cliente..."
                                      className="min-h-[80px]"
                                      {...field}
                                      value={field.value || ''}
                                      data-testid="input-profile-observations"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
              <p className="flex items-start gap-2 text-xs text-muted-foreground mt-3"><Info className="h-4 w-4 shrink-0" />
                El matching depende de condiciones publicadas por cada financiera. Si falta información, se indicará como insuficiente; no se inventarán coincidencias.
              </p>
            </div>

            {onPublicSubmit ? (
            <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t bg-background/95 backdrop-blur py-3 px-1 shadow-sm">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => onSuccess?.()}
                data-testid="button-cancel"
              >
                Volver
              </Button>
              <Button 
                type="submit" 
                disabled={isLoading}
                className="bg-primary text-white hover:bg-primary-dark"
                data-testid="button-submit-client"
              >
                {isLoading && <i className="fas fa-spinner fa-spin mr-2"></i>}
                {submitLabel || "Enviar mi información"}
              </Button>
            </div>

            ) : (
              <div className="cn-form-actions sticky bottom-0 z-10 rounded-t-lg px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] space-y-2" data-testid="profile-form-actions">
                <div className="flex items-center justify-between gap-2">
                  <Button type="button" variant="ghost" className="h-9 px-2 text-xs text-muted-foreground" disabled={isLoading} onClick={()=>onSuccess?.()} data-testid="button-cancel">Salir sin cambios</Button>
                  {hasNext && client?.id && <Button type="submit" variant="outline" className="h-9 px-2 text-xs" disabled={isLoading} data-testid="button-submit-client">{isLoading ? "Guardando..." : "Guardar y salir"}</Button>}
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-2" data-testid="profile-step-actions">
                  <Button type="button" variant="outline" className="h-11 min-w-0 px-2" disabled={isLoading||!inFinancial} data-testid="profile-previous" onClick={()=>financialIndex>0 ? goSection("perfilamiento",financialSections[financialIndex-1].id) : goSection("datos-basicos")}>Anterior</Button>
                  {hasNext ? <Button type="button" className="h-11 min-w-0 px-2 whitespace-normal text-xs sm:text-sm" disabled={isLoading} data-testid="profile-next" onClick={()=>goSection("perfilamiento",nextFinancial?.id||"income")}>{nextFinancial ? "Siguiente: "+nextFinancial.label : "Siguiente: perfil financiero"}</Button> :
                    <Button type="submit" className="h-11 min-w-0 px-2 whitespace-normal" disabled={isLoading} data-testid="button-submit-client">{isLoading ? "Guardando..." : "Guardar perfil"}</Button>}
                </div>
                <p className="text-center text-[11px] text-muted-foreground">{inFinancial && financialIndex>=0 ? "Perfil financiero · "+(financialIndex+1)+" de "+financialSections.length : inFinancial ? "Revisa los datos señalados" : "Contacto y negocio"}</p>
              </div>
            )}
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
