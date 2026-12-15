import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/queryClient";
import { Loader2, Info } from "lucide-react";

const inviteBrokerSchema = z.object({
  email: z.string().email("Email inválido"),
  firstName: z.string().min(1, "El nombre es requerido"),
  lastName: z.string().min(1, "El apellido es requerido"),
  phone: z.string().optional(),
  message: z.string().optional(),
  promoCode: z.string().optional(),
  promoMode: z.enum(["none", "annual_courtesy"]).default("none"),
  role: z.enum(["broker", "master_broker"]).default("broker"),
  masterBrokerId: z.string().optional(),
});

type InviteBrokerFormData = z.infer<typeof inviteBrokerSchema>;

interface InviteBrokerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function InviteBrokerModal({ isOpen, onClose }: InviteBrokerModalProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";
  const queryClient = useQueryClient();

  const form = useForm<InviteBrokerFormData>({
    resolver: zodResolver(inviteBrokerSchema),
    defaultValues: {
      email: "",
      firstName: "",
      lastName: "",
      phone: "",
      message: "",
      promoCode: "",
      promoMode: "none",
      role: "broker",
      masterBrokerId: "",
    },
  });

  const masters = useQuery<{masterBrokers?: {id:string; firstName?:string; lastName?:string; email?:string; isActive?:boolean; status?:string}[]}>({
    queryKey: ["/api/broker-network"], enabled: isSuperAdmin && isOpen,
  });
  const eligibleMasters = (masters.data?.masterBrokers || []).filter(m=>m.isActive!==false && m.status!=="inactive" && m.status!=="suspended");
  const inviteBrokerMutation = useMutation({
    mutationFn: async (data: InviteBrokerFormData) => {
      const {masterBrokerId,...rest}=data;
      const response = await apiRequest("POST", "/api/broker-invitations", {...rest,...(isSuperAdmin&&data.role==="broker"&&masterBrokerId?{masterBrokerId}:{})});
      return await response.json();
    },
    onSuccess: (data: { invitationSent?: boolean; message?: string; broker?: { role?: string } }) => {
      if (!data.invitationSent) {
        toast({
          title: "Invitación pendiente de envío",
          description: data.message || "El correo no salió. Intenta reenviar la invitación.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Invitación enviada",
        description: data.broker?.role === "master_broker"
          ? "El correo de activación se envió al Master Broker."
          : "El correo de activación se envió al Broker.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/broker-network"] });
      form.reset();
      onClose();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "No se pudo enviar la invitación",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: InviteBrokerFormData) => {
    inviteBrokerMutation.mutate(data);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md max-h-[90dvh] flex flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle>{isSuperAdmin ? "Invitar Broker o Master Broker" : "Invitar Broker a mi Red"}</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 min-h-0">
            <div className="space-y-4 min-h-0 flex-1 overflow-y-auto pr-2">
            {isSuperAdmin && (
              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Rol del invitado</FormLabel>
                    <Select onValueChange={v=>{field.onChange(v);form.setValue("masterBrokerId","");}} value={field.value}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Seleccionar rol" /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="broker">Broker</SelectItem>
                        <SelectItem value="master_broker">Master Broker</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {isSuperAdmin && form.watch("role")==="broker" && <FormField control={form.control} name="masterBrokerId" render={({field})=><FormItem>
              <FormLabel>Afiliación comercial</FormLabel><Select value={field.value||"direct"} onValueChange={v=>field.onChange(v==="direct"?"":v)}><FormControl><SelectTrigger><SelectValue/></SelectTrigger></FormControl><SelectContent><SelectItem value="direct">Sin Master · Broker directo</SelectItem>{eligibleMasters.map(m=><SelectItem key={m.id} value={m.id}>{m.firstName} {m.lastName} · {m.email}</SelectItem>)}</SelectContent></Select>
              <p className="text-xs text-muted-foreground">{masters.isLoading?"Consultando Masters...":masters.isError?"No fue posible consultar Masters; reintenta antes de afiliar.":field.value?"El asesor quedará afiliado desde su registro.":"El asesor pertenecerá directamente a Crédito Negocios."}</p>
              {masters.isError&&<Button type="button" variant="outline" size="sm" onClick={()=>masters.refetch()}>Reintentar</Button>}<FormMessage/>
            </FormItem>}/>}
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email del Broker *</FormLabel>
                  <FormControl>
                    <Input 
                      type="email"
                      placeholder="broker@email.com"
                      {...field}
                      data-testid="input-broker-email"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="firstName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre *</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="Juan"
                        {...field}
                        data-testid="input-first-name"
                      />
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
                    <FormLabel>Apellido *</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="Pérez"
                        {...field}
                        data-testid="input-last-name"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Teléfono</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="55-1234-5678"
                      {...field}
                      data-testid="input-phone"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Mensaje Personal (Opcional)</FormLabel>
                  <FormControl>
                    <Textarea rows={2} 
                      placeholder="Te invito a formar parte de mi red de brokers. Podremos colaborar en solicitudes de crédito..."
                      {...field}
                      data-testid="textarea-message"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField control={form.control} name="promoMode" render={({ field }) => (
              <FormItem>
                <FormLabel>Beneficio de bienvenida</FormLabel>
                <Select value={field.value} onValueChange={value => {
                  field.onChange(value);
                  if (value === "none") form.setValue("promoCode", "");
                }}>
                  <FormControl>
                    <SelectTrigger data-testid="select-invitation-promo-mode">
                      <SelectValue placeholder="Seleccionar beneficio" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="none">Sin cupón (acceso gratuito actual)</SelectItem>
                    <SelectItem value="annual_courtesy">Cortesía de 12 meses con cupón</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />
            {form.watch("promoMode") === "annual_courtesy" && (
              <FormField control={form.control} name="promoCode" render={({ field }) => (
                <FormItem>
                  <FormLabel>Código de cortesía (12 meses)</FormLabel>
                  <FormControl>
                    <Input placeholder="Código activo de 12 meses (o predeterminado)" {...field}
                      value={field.value || ""} data-testid="input-invitation-promo-code" />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">
                    Si lo dejas vacío se intentará utilizar el cupón anual predeterminado.
                    Si eliges esta opción, el cupón debe estar activo y vigente.
                  </p>
                  <FormMessage />
                </FormItem>
              )} />
            )}

            <div className="p-3 bg-primary/5 border border-primary/20 rounded-lg">
              <div className="flex items-center space-x-2.5">
                <Info className="w-4 h-4 text-primary shrink-0" />
                <div className="text-sm">
                  <p className="font-semibold text-foreground text-xs">¿Cómo funciona?</p>
                  <p className="text-xs text-muted-foreground">La persona recibirá un enlace privado de activación válido por 24 horas. Solo recibirá una cortesía si seleccionas y validas un cupón. Nunca enviamos contraseñas por correo.</p>
                </div>
              </div>
            </div>

            </div>
            <DialogFooter className="shrink-0 gap-2 pt-3 mt-3 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={inviteBrokerMutation.isPending}
                data-testid="button-cancel"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={inviteBrokerMutation.isPending}
                data-testid="button-send-invitation"
              >
                {inviteBrokerMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Enviando...
                  </>
                ) : (
                  "Enviar Invitación"
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}