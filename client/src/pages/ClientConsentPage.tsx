import { useEffect, useState } from "react";
import { buildApiUrl } from "@/lib/runtimeConfig";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Button } from "@/components/ui/button";
import { CheckCircle2, FileDown, LockKeyhole, ShieldCheck } from "lucide-react";

/** Public, one-time signing page for the CLIENT, not a Broker login. */
export default function ClientConsentPage() {
  const token = decodeURIComponent(window.location.pathname.split("/").pop() || "");
  const [record,setRecord]=useState<{
    signerName:string;signerCapacity:string;document?:string;expiresAt:string;
    signed?:boolean;revoked?:boolean;
  }|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [code,setCode]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [requested,setRequested]=useState(false);
  const [success,setSuccess]=useState("");
  const [revoked,setRevoked]=useState(false);
  const [receiptAvailable,setReceiptAvailable]=useState(true);
  const [revokeRequested,setRevokeRequested]=useState(false);
  const [revokeCode,setRevokeCode]=useState("");
  useEffect(()=>{
    let cancelled=false;
    fetch(buildApiUrl("/api/client-consent/"+encodeURIComponent(token)),{cache:"no-store"})
      .then(async(r)=>{
        const j=await r.json();
        if(!r.ok) throw new Error(j.message||"Enlace de autorización no disponible.");
        return j;
      }).then(j=>{if(!cancelled){
        setRecord(j);
        if(j.signed) {
          setReceiptAvailable(!j.linkExpired);
          setSuccess(j.revoked
            ?"Esta autorización fue revocada. Se conserva constancia histórica."
            :"Autorización registrada anteriormente.");
          setRevoked(Boolean(j.revoked));
        }
      }})
      .catch(e=>{if(!cancelled)setError(e.message);})
      .finally(()=>{if(!cancelled)setLoading(false);});
    return ()=>{cancelled=true;};
  },[token]);
  async function submit(path:string,body?:object) {
    setBusy(true);setError("");
    try{
      const r=await fetch(buildApiUrl("/api/client-consent/"+encodeURIComponent(token)+path),{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(body||{}),credentials:"omit",cache:"no-store",
      });
      const j=await r.json();
      if(!r.ok) throw new Error(j.message||"No fue posible procesar tu solicitud.");
      return j;
    } catch(e:any){setError(e.message||"Error al comunicarse con Crédito Negocios");return null;}
    finally{setBusy(false);}
  }
  async function sendOtp(){
    const response=await submit("/request-otp");
    if(response)setRequested(true);
  }
  async function verify(){
    if(!confirmed||code.length!==6){setError("Debes aceptar expresamente y escribir los seis dígitos.");return;}
    const response=await submit("/verify-otp",{code,confirmed});
    if(response?.success) {
      setSuccess(response.message||"Autorización registrada.");
      setRecord(null);
    }
  }
  async function startRevocation(){
    const r=await submit("/revoke/request-otp");
    if(r?.success)setRevokeRequested(true);
  }
  async function completeRevocation(){
    if(revokeCode.length!==6){setError("Introduce el código de seis dígitos.");return;}
    const r=await submit("/revoke/verify-otp",{code:revokeCode});
    if(r?.success){
      setRevoked(true);
      setSuccess("Autorización revocada mediante OTP. Su evidencia original se conserva como historial.");
      setRevokeRequested(false);
    }
  }
  return (
    <div className="min-h-screen bg-[#f3f7f9] text-[#18354b] flex flex-col">
      {/* Institutional public header */}
      <header className="bg-[#1f476b] text-white border-b border-white/15">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 min-h-[68px] py-3 flex items-center justify-between gap-4 flex-wrap">
          <img
            src="/credito-negocios-07.jpg"
            alt="Crédito Negocios"
            className="h-9 sm:h-10 w-auto object-contain"
            style={{ clipPath: "inset(1px)" }}
          />
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#80e5cd]">
            <LockKeyhole className="w-3.5 h-3.5" />
            Autorización segura vía OTP
          </span>
        </div>
      </header>

      <main className="flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <div className="mx-auto max-w-3xl rounded-2xl border border-[#dce5eb] bg-white shadow-sm p-5 sm:p-8 space-y-6">
          <header className="border-b border-[#dce5eb] pb-5 space-y-2">
            <p className="inline-flex items-center gap-1.5 font-bold text-[#007f68] text-xs uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              Crédito Negocios
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#18354b]">
              Autorización del titular del expediente
            </h1>
            <p className="text-sm text-[#536575] leading-relaxed">
              Esta autorización es independiente del Convenio de Colaboración de cualquier Broker.
              No se realizan consultas a Buró de Crédito ni al SAT mediante este proceso.
            </p>
          </header>

          {loading && <p role="status" className="text-sm text-[#536575]">Consultando documento y vigencia del enlace...</p>}
          {error && <p role="alert" className="text-sm text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-md p-3.5 font-medium">{error}</p>}

          {success && (
            <div role="status" className="border border-[#a7f3d0] rounded-xl p-5 bg-[#e5f4ef] text-[#065f46] space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#007f68] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-bold text-base">Autorización registrada</h2>
                  <p className="text-sm mt-1">{success}</p>
                  <p className="text-xs mt-2 text-[#065f46]/90">
                    El registro histórico identifica el documento y la financiera específica. Conserva este mensaje para referencia.
                  </p>
                </div>
              </div>
              {receiptAvailable ? (
                <a
                  className="inline-flex items-center gap-2 rounded-md bg-[#007f68] hover:bg-[#006653] text-white px-4 py-2.5 text-sm font-semibold transition-colors"
                  href={buildApiUrl("/api/client-consent/"+encodeURIComponent(token)+"/comprobante")}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FileDown className="w-4 h-4" />
                  Descargar comprobante histórico PDF
                </a>
              ) : (
                <p className="text-xs">
                  El enlace de descarga ya venció. Para recibir una copia de tu comprobante, solicita su entrega a info@creditonegocios.com.mx; verificaremos tu identidad antes de proporcionarlo.
                </p>
              )}

              {!revoked && !revokeRequested && (
                <div className="pt-2 border-t border-[#a7f3d0]">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={startRevocation}
                    className="bg-white border-[#a7f3d0] text-[#065f46] hover:bg-white/80 min-h-10 text-sm"
                    data-testid="button-request-revocation"
                  >
                    Solicitar revocación mediante código al correo
                  </Button>
                </div>
              )}

              {!revoked && revokeRequested && (
                <div className="pt-3 border-t border-[#a7f3d0] space-y-3">
                  <p className="text-sm font-medium">Introduce el nuevo código enviado a tu correo para revocar esta autorización.</p>
                  <InputOTP
                    maxLength={6}
                    value={revokeCode}
                    onChange={(val) => setRevokeCode(val.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    data-testid="input-revocation-otp"
                  >
                    <InputOTPGroup className="gap-1.5">
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <InputOTPSlot
                          key={i}
                          index={i}
                          className="h-11 w-10 sm:w-11 rounded-md border border-[#8193a8] bg-white text-base font-bold text-[#18354b] tabular-nums"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={busy || revokeCode.length !== 6}
                    onClick={completeRevocation}
                    className="min-h-11"
                  >
                    Confirmar revocación
                  </Button>
                </div>
              )}
            </div>
          )}

          {record && !success && (
            <>
              <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#dce5eb] bg-[#f8fafc] p-4 text-sm">
                <div>
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#536575]">Firmante</span>
                  <strong className="mt-0.5 block text-[#18354b]">{record.signerName}</strong>
                </div>
                <div>
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#536575]">Carácter</span>
                  <strong className="mt-0.5 block text-[#18354b]">
                    {record.signerCapacity === "legal_representative" ? "Representante de persona moral" : "Cliente titular"}
                  </strong>
                </div>
                <div>
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#536575]">Enlace válido hasta</span>
                  <strong className="mt-0.5 block text-[#18354b] tabular-nums">
                    {new Date(record.expiresAt).toLocaleString("es-MX")}
                  </strong>
                </div>
              </section>

              <section aria-label="Documento íntegro de autorización" className="border border-[#dce5eb] rounded-xl bg-[#fafcfe] p-4 sm:p-5 max-h-96 overflow-y-auto">
                <pre className="text-xs sm:text-sm whitespace-pre-wrap font-sans leading-relaxed text-[#18354b]">{record.document}</pre>
              </section>

              <label className="flex items-start gap-3 text-sm rounded-xl border border-[#dce5eb] bg-[#f8fafc] p-4 cursor-pointer has-[:checked]:border-[#007f68] has-[:checked]:bg-[#e5f4ef]/60 transition-colors">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={e => setConfirmed(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#007f68] shrink-0"
                  data-testid="checkbox-client-consent"
                />
                <span className="leading-relaxed text-[#18354b]">
                  He leído el documento íntegro y <strong>autorizo expresamente</strong> la transferencia de este expediente exclusivamente a la financiera indicada y para la finalidad especificada.
                </span>
              </label>

              {!requested ? (
                <Button
                  type="button"
                  disabled={busy || !confirmed}
                  onClick={sendOtp}
                  data-testid="button-request-client-otp"
                  className="w-full sm:w-auto min-h-12 px-6 bg-[#007f68] hover:bg-[#006653] text-white font-semibold rounded-[10px]"
                >
                  {busy ? "Solicitando código..." : "Enviar código de verificación a mi correo"}
                </Button>
              ) : (
                <div className="space-y-4 rounded-xl border border-[#dce5eb] bg-[#f8fafc] p-4 sm:p-5">
                  <p className="text-sm text-[#18354b]">
                    Se envió un código de seis dígitos al correo registrado para esta solicitud. Caduca en 10 minutos.
                  </p>
                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-[#18354b]" htmlFor="client-consent-code">
                      Código OTP de 6 dígitos
                    </label>
                    <InputOTP
                      id="client-consent-code"
                      maxLength={6}
                      value={code}
                      onChange={(val) => setCode(val.replace(/\D/g, "").slice(0, 6))}
                      inputMode="numeric"
                      data-testid="input-client-consent-otp"
                    >
                      <InputOTPGroup className="gap-1.5 sm:gap-2">
                        {[0, 1, 2, 3, 4, 5].map((i) => (
                          <InputOTPSlot
                            key={i}
                            index={i}
                            className="h-12 w-10 sm:w-12 rounded-md border border-[#8193a8] bg-white text-lg font-bold text-[#18354b] tabular-nums"
                          />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                  <Button
                    type="button"
                    disabled={busy || !confirmed || code.length !== 6}
                    onClick={verify}
                    data-testid="button-verify-client-consent"
                    className="w-full sm:w-auto min-h-12 px-6 bg-[#007f68] hover:bg-[#006653] text-white font-semibold rounded-[10px]"
                  >
                    {busy ? "Validando..." : "Confirmar autorización mediante OTP"}
                  </Button>
                  <p className="text-xs text-[#536575]">
                    Si el código expiró, solicita que te envíen nuevamente el enlace o vuelve a intentar después del periodo de seguridad.
                  </p>
                </div>
              )}
            </>
          )}

          {!loading && !record && !success && !error && <p className="text-sm text-[#536575]">Enlace no disponible.</p>}
        </div>
      </main>
    </div>
  );
}
