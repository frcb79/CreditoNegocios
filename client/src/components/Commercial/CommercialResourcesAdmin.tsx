import { useEffect, useState } from "react";
import { renderCommercialGraphic } from "@/lib/commercialGraphicRenderer";
import CommercialLibraryToolbar, { INITIAL_LIBRARY_FILTERS } from "./CommercialLibraryToolbar";
import CommercialTemplateCard from "./CommercialTemplateCard";
import { COMMERCIAL_STYLES, filterCommercialTemplates, type CommercialLibraryFilters } from "@/lib/commercialLibrary";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Upload, ShieldCheck, Library, Inbox, Eye, Trash2, Send } from "lucide-react";
import {
  commercialResourceUploadSchema, COM_RES_EXAMPLE
} from "@shared/commercialResourceDefinition";
import { templateSvg, type PublishedCommercialTemplate } from "@/lib/commercialResources";

type Suggestion = {
  id: string;
  user_id: string;
  tenant_id: string | null;
  first_name: string;
  last_name: string;
  suggestion: string;
  product: string | null;
  channel: string | null;
  created_at: string;
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error("No se pudieron cargar los registros");
  return response.json();
}

async function postJson(url: string, body: unknown = {}): Promise<any> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "No fue posible guardar los cambios");
  return data;
}

function GraphicDraftPreview({template}:{template:PublishedCommercialTemplate}) {
  const [role,setRole]=useState<"broker"|"master_broker">("broker");
  const [image,setImage]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    setImage("");setError("");
    renderCommercialGraphic(template,role==="broker"?
      {displayName:"María Fernanda López",whatsapp:"5512345678"}:
      {displayName:"Grupo Horizonte Capital",whatsapp:"5598764321"}
    ).then(canvas=>{if(active)setImage(canvas.toDataURL("image/png"));})
    .catch(e=>{if(active)setError(e.message);});
    return()=>{active=false;};
  },[template.id,role]);
  return <div className="space-y-2" data-testid="resource-admin-graphic-preview">
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant={role==="broker"?"default":"outline"} onClick={()=>setRole("broker")}>Simular Broker</Button>
      <Button type="button" size="sm" variant={role==="master_broker"?"default":"outline"} onClick={()=>setRole("master_broker")}>Simular Master</Button>
    </div>
    {image?<img className="max-h-[68vh] w-full object-contain rounded-md" alt={"Vista previa técnica "+role} src={image} />:
      <p className="text-xs">{error||"Generando vista previa..."}</p>}
    <p className="text-xs text-muted-foreground">
      Solo vista previa para Super Admin con identidades ficticias. No publica ni atribuye leads.
    </p>
  </div>;
}

const DEFAULT_ADMIN_FILTERS = {...INITIAL_LIBRARY_FILTERS, status:"available"};

type AdminSection = "resumen" | "prospeccion" | "plantillas" | "importar" | "sugerencias";
export default function CommercialResourcesAdmin({section="plantillas",onNavigate}:{section?:AdminSection;onNavigate?:(section:AdminSection)=>void}={}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [json, setJson] = useState(JSON.stringify(COM_RES_EXAMPLE, null, 2));
  const [working, setWorking] = useState(false);
  const [archive, setArchive] = useState<File | null>(null);
  const [graphicMap, setGraphicMap] = useState<File | null>(null);
  const [graphicBackground, setGraphicBackground] = useState<File | null>(null);
  const [importReport, setImportReport] = useState<{ scanned:number;created:number;existing:number;requiresTypographyReview:number;batchId?:string } | null>(null);
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const [selectedDraftIds,setSelectedDraftIds]=useState<string[]>([]);
  const [publishDialogOpen,setPublishDialogOpen]=useState(false);
  const [bulkPublicationApproved,setBulkPublicationApproved]=useState(false);
  const [catalogPage,setCatalogPage]=useState(0);
  const [libraryFilters, setLibraryFilters] = useState<CommercialLibraryFilters>({...DEFAULT_ADMIN_FILTERS});

  const { data: campaignOverview } = useQuery<{ clicks: number; links: number; received: number; linked: number }>({
    queryKey: ["/api/commercial-resources/overview"],
    queryFn: () => getJson("/api/commercial-resources/overview")
  });

  const { data: templates = [], isLoading: loadingTemplates, error: templateError } = useQuery<PublishedCommercialTemplate[]>({
    queryKey: ["/api/admin/commercial-resources/templates"],
    queryFn: () => getJson("/api/admin/commercial-resources/templates")
  });
  const { data: suggestions = [], isLoading: loadingSuggestions } = useQuery<Suggestion[]>({
    queryKey: ["/api/admin/commercial-resources/suggestions"],
    queryFn: () => getJson("/api/admin/commercial-resources/suggestions")
  });
  // Preserve the selected revision when the list refreshes after imports or publication.
  const visibleTemplates = filterCommercialTemplates(templates, libraryFilters);
  const previewTemplate = visibleTemplates.find(item => item.id === previewTemplateId) ?? null;
  const catalogPageCount=Math.max(1,Math.ceil(visibleTemplates.length/12));
  const currentCatalogPage=Math.min(catalogPage,catalogPageCount-1);
  const catalogPageItems=visibleTemplates.slice(currentCatalogPage*12,(currentCatalogPage+1)*12);

  const retiredCount=templates.filter(item=>item.status==="retired").length;
  const visibleDrafts=visibleTemplates.filter(item=>item.status==="draft");
  const selectedDrafts=templates.filter(item=>selectedDraftIds.includes(item.id)&&item.status==="draft");
  const selectedSlugs=selectedDrafts.map(item=>item.slug);
  const duplicatedSlugCount=selectedSlugs.length-new Set(selectedSlugs).size;
  const typographyPending=selectedDrafts.filter(item=>
    item.definition.graphic?.typographyReviewRequired).length;
  const replacedPublishedCount=templates.filter(item=>
    item.status==="published"&&selectedSlugs.includes(item.slug)).length;
  const publicationReady=selectedDrafts.length>0&&selectedDrafts.length<=200&&
    duplicatedSlugCount===0&&typographyPending===0;
  const toggleDraft=(id:string,checked:boolean)=>{
    setSelectedDraftIds(previous=>checked
      ? Array.from(new Set([...previous,id])):previous.filter(value=>value!==id));
  };
  const selectBatch=(batch:string)=>{
    setSelectedDraftIds(templates.filter(item=>item.status==="draft"&&
      item.import_batch_id===batch).map(item=>item.id));
  };
  const deleteDrafts=async(ids:string[])=>{
    if(working || ids.length<1)return;
    const unique=Array.from(new Set(ids)).filter(id=>templates.some(t=>t.id===id&&t.status==="draft"));
    if(unique.length!==ids.length)return;
    const message="Vas a eliminar definitivamente "+ids.length+
      " borrador(es), sus imágenes y sus metadatos. NO afectará plantillas publicadas. ¿Continuar?";
    if(!window.confirm(message))return;
    if(ids.length>1 && window.prompt("Para confirmar la eliminación del lote escribe BORRAR:")!=="BORRAR")return;
    setWorking(true);
    try{
      const result=await postJson("/api/admin/commercial-resources/drafts/delete",{ids});
      await Promise.all([
        queryClient.invalidateQueries({queryKey:["/api/admin/commercial-resources/templates"]}),
        queryClient.invalidateQueries({queryKey:["/api/commercial-resources/templates"]})
      ]);
      setSelectedDraftIds(previous=>previous.filter(id=>!ids.includes(id)));
      if(previewTemplateId&&ids.includes(previewTemplateId))setPreviewTemplateId(null);
      toast({title:"Borradores eliminados",description:result.deleted+" eliminado(s). Ninguna publicación fue afectada."});
    }catch(error:any){toast({title:"No se pudieron eliminar",description:error.message,variant:"destructive"});}
    finally{setWorking(false);}
  };

  // One batch may contain older draft revisions of the same campaign.
  // Offer an explicit choice of the newest version without altering the
  // existing selection behavior used by bulk deletion.
  const keepLatestDraftPerTemplate=()=>{
    const latest=new Map<string,PublishedCommercialTemplate>();
    for(const item of selectedDrafts){
      const current=latest.get(item.slug);
      if(!current||item.version>current.version)latest.set(item.slug,item);
    }
    setSelectedDraftIds(Array.from(latest.values()).map(item=>item.id));
    setBulkPublicationApproved(false);
  };

  const publishSelectedDrafts=async()=>{
    if(working||!publicationReady||!bulkPublicationApproved)return;
    const ids=selectedDrafts.map(item=>item.id);
    setWorking(true);
    try{
      const result=await postJson("/api/admin/commercial-resources/drafts/publish",{
        ids,editorialLegalApproved:true,
      });
      await Promise.all([
        queryClient.invalidateQueries({queryKey:["/api/admin/commercial-resources/templates"]}),
        queryClient.invalidateQueries({queryKey:["/api/commercial-resources/templates"]}),
      ]);
      setSelectedDraftIds(previous=>previous.filter(id=>!ids.includes(id)));
      setPublishDialogOpen(false);
      setBulkPublicationApproved(false);
      toast({title:"Lote publicado correctamente",
        description:result.published+" plantilla(s) publicadas. "+
          result.retired+" versión(es) anteriores retiradas."});
    }catch(error:any){
      toast({title:"No se publicó el lote",description:error.message,
        variant:"destructive"});
    }finally{setWorking(false);}
  };

  const validateDraft = () => {
    let parsed: unknown;
    if (json.length > 32_000) throw new Error("El archivo JSON supera 32 KB");
    try { parsed = JSON.parse(json); }
    catch { throw new Error("El archivo no es JSON válido"); }
    const result = commercialResourceUploadSchema.safeParse(parsed);
    if (!result.success) throw new Error(result.error.issues[0]?.message || "El contenido no cumple el formato");
    return result.data;
  };
  const submitDraft = async () => {
    setWorking(true);
    try {
      const data = validateDraft();
      await postJson("/api/admin/commercial-resources/templates", data);
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/commercial-resources/templates"] });
      toast({ title: "Borrador guardado", description: "No está visible para brokers. Publícalo cuando lo apruebes." });
    } catch (error: any) { toast({ title: "No se pudo guardar", description: error.message, variant: "destructive" }); }
    finally { setWorking(false); }
  };
  const importGraphics = async () => {
    const bulk=Boolean(archive);
    if(!bulk && (!graphicMap||!graphicBackground))return;
    if (archive && archive.size > 50 * 1024 * 1024) {
      toast({ title:"ZIP demasiado grande", description:"El límite de carga es 50 MB.", variant:"destructive" });
      return;
    }
    setWorking(true);setImportReport(null);
    try {
      const payload=new FormData();
      if(archive)payload.append("archive",archive);
      else{
        payload.append("map",graphicMap!);
        payload.append("background",graphicBackground!);
      }
      const response=await fetch("/api/admin/commercial-resources/graphic-import",{
        method:"POST",credentials:"include",body:payload
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.detail||result.message||"Error en importación");
      setImportReport(result);
      setArchive(null);setGraphicMap(null);setGraphicBackground(null);
      await queryClient.invalidateQueries({queryKey:["/api/admin/commercial-resources/templates"]});
      // Immediately show the newly imported artwork in the approval preview.
      const firstImportedId=result.items?.find((item:any)=>item.result==="draft")?.id ||
        result.items?.[0]?.id;
      if(typeof firstImportedId==="string"){
        setLibraryFilters({...DEFAULT_ADMIN_FILTERS});
        setPreviewTemplateId(firstImportedId);
      }
      toast({title:"Borradores importados",description:`${result.created} nuevos, ${result.existing} existentes. Nada publicado.`});
    }catch(err:any){toast({title:"No fue posible importar",description:err.message,variant:"destructive"});}
    finally{setWorking(false);}
  };

  const changeStyle = async (template:PublishedCommercialTemplate, style:string) => {
    if(working)return;
    setWorking(true);
    try {
      const result=await fetch("/api/admin/commercial-resources/templates/"+
        encodeURIComponent(template.id)+"/style",{
        method:"POST",credentials:"include",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({style:style==="unclassified"?null:style})
      });
      const payload=await result.json().catch(()=>({}));
      if(!result.ok)throw new Error(payload.message||"No se pudo guardar la categoría");
      await Promise.all([
        queryClient.invalidateQueries({queryKey:["/api/admin/commercial-resources/templates"]}),
        queryClient.invalidateQueries({queryKey:["/api/commercial-resources/templates"]})
      ]);
      toast({title:"Categoría actualizada",description:"El diseño original no se modificó."});
    }catch(error:any){
      toast({title:"Error al clasificar",description:error.message,variant:"destructive"});
    }finally{setWorking(false);}
  };

  const changePublication = async (template: PublishedCommercialTemplate, action: "publish" | "retire") => {
    if (!window.confirm(action === "publish"
      ? "¿Publicar esta versión para Brokers y Masters? La versión anterior del mismo identificador se retirará."
      : "¿Retirar este material de la biblioteca de los brokers?")) return;
    setWorking(true);
    try {
      if(action==="publish" && template.definition.graphic){
        if(template.definition.graphic.typographyReviewRequired){
          throw new Error("Esta versión necesita confirmar tamaños y tipografías del mapa antes de publicarse.");
        }
        if(!window.confirm("Confirmación FINAL: ¿están aprobados comercial y legalmente fotografía, claims, tipografía y arte original?")){
          return;
        }
      }
      await postJson("/api/admin/commercial-resources/templates/" + encodeURIComponent(template.id) + "/" + action,
        action==="publish" && template.definition.graphic ? {editorialLegalApproved:true} : {});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/admin/commercial-resources/templates"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/commercial-resources/templates"] })
      ]);
      toast({ title: action === "publish" ? "Plantilla publicada" : "Plantilla retirada" });
    } catch (error: any) { toast({ title: "No fue posible completar la acción", description: error.message, variant: "destructive" }); }
    finally { setWorking(false); }
  };

  return (
    <section className="space-y-5" data-testid="commercial-resources-admin">
      {section==="resumen" && <div className="space-y-4"><div className="grid grid-cols-2 lg:grid-cols-4 gap-3" data-testid="admin-commercial-summary">{[["Enlaces emitidos",campaignOverview?.links],["Visitas al formulario",campaignOverview?.clicks],["Prospectos recibidos",campaignOverview?.received],["Plantillas publicadas",loadingTemplates||templateError?undefined:templates.filter(t=>t.status==="published").length]].map(([label,count])=><div key={String(label)} className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-bold">{count??"—"}</p></div>)}</div><p className="text-xs text-muted-foreground">Acumulados históricos. Las aperturas no representan solicitudes ni visitantes únicos.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{([["prospeccion","Supervisar prospección"],["plantillas","Revisar biblioteca"],["importar","Importar materiales"],["sugerencias","Consultar sugerencias"]] as const).map(([id,label])=><Button key={id} variant="outline" className="h-auto min-h-12 whitespace-normal text-left" onClick={()=>onNavigate?.(id)}>{label}</Button>)}</div></div>}
      {section==="importar" && <>
      <div className="rounded-xl border bg-card p-4 space-y-4" data-testid="resource-admin-graphic-import">
        <h3 className="font-semibold flex gap-2 items-center"><Upload className="w-4 h-4" />
          Importar lote de plantillas (ZIP)
        </h3>
        <p className="text-xs text-muted-foreground">
          Sube un archivo ZIP con las imágenes y sus mapas. Límite: 50 MB.
          Se validan los materiales y se guardan como borradores; ningún diseño se publica automáticamente.
        </p>
        <label className="block text-xs font-medium">
          Archivo ZIP de plantillas
          <input className="block mt-1 w-full text-sm" type="file" accept=".zip,application/zip"
            data-testid="resource-graphic-zip" onChange={e=>{setArchive(e.target.files?.[0]||null);setGraphicMap(null);setGraphicBackground(null);}} />
        </label>
        <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer text-muted-foreground">Importar una plantilla individual (opcional)</summary>
          <div className="mt-3 space-y-3">
        <p className="text-xs font-medium">O importar una plantilla individual:</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs">
            Mapa JSON
            <input className="block mt-1 w-full text-sm" type="file" accept=".json,application/json"
              disabled={Boolean(archive)} data-testid="resource-graphic-map"
              onChange={e=>setGraphicMap(e.target.files?.[0]||null)} />
          </label>
          <label className="text-xs">
            PNG maestro
            <input className="block mt-1 w-full text-sm" type="file" accept="image/png"
              disabled={Boolean(archive)} data-testid="resource-graphic-background"
              onChange={e=>setGraphicBackground(e.target.files?.[0]||null)} />
          </label>
        </div>
          </div>
        </details>
        <Button type="button" disabled={working||(!archive&&!(graphicMap&&graphicBackground))}
          data-testid="resource-graphic-import-submit" onClick={importGraphics}>
          {working?"Importando…":"Importar como borradores"}
        </Button>
        {importReport?.batchId && importReport.created>0 && (
          <Button size="sm" type="button" variant="outline"
            onClick={()=>{selectBatch(importReport.batchId!);onNavigate?.("plantillas");}}>
            Seleccionar borradores de este ZIP
          </Button>
        )}
        {importReport&&<p className="text-sm" data-testid="resource-graphic-import-report">
          Revisados: {importReport.scanned} · Borradores nuevos: {importReport.created} ·
          Ya existentes: {importReport.existing} · Tipografía pendiente: {importReport.requiresTypographyReview}.
          Ninguna plantilla se publicó.
        </p>}
      </div>
      </>}
      {section==="plantillas" && <div className="rounded-xl border bg-card p-4 space-y-4" data-testid="resource-admin-catalog">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold flex gap-2 items-center">
            <Library className="h-4 w-4" /> Plantillas importadas · revisión y publicación
          </h3>
          <span className="text-xs text-muted-foreground" data-testid="resource-admin-template-count">
            {templates.length} {templates.length === 1 ? "versión" : "versiones"}
          </span>
        </div>
        {templateError && <p className="text-sm text-destructive">No se pudo consultar el catálogo administrativo.</p>}
        <CommercialLibraryToolbar templates={templates} filters={libraryFilters}
          onChange={filters=>{setLibraryFilters(filters);setCatalogPage(0);}} includeStatus />
        <div className="rounded-lg border p-3 space-y-2" data-testid="resource-admin-draft-deletion">
          <p className="text-xs text-muted-foreground">
            Selecciona los borradores filtrados y publícalos todos con una sola confirmación (máximo 200). Solo se publican versiones aprobadas; las anteriores quedan en el historial. También puedes eliminar borradores sin vínculos a campañas.
          </p>
          {visibleDrafts.length===0 && <p className="text-xs font-medium text-amber-800 dark:text-amber-300" data-testid="no-deletable-resource-drafts">
            No hay borradores eliminables en esta vista; por eso el botón de eliminar está deshabilitado.
          </p>}
          <div className="flex flex-wrap gap-2">
            {retiredCount>0 && <Button type="button" size="sm" variant="outline"
              aria-pressed={libraryFilters.status==="retired"}
              onClick={()=>setLibraryFilters(previous=>({...previous,status:previous.status==="retired"?"available":"retired"}))}
              data-testid="toggle-resource-retired">
              {libraryFilters.status==="retired"?"Ocultar retiradas":`Ver retiradas (${retiredCount})`}
            </Button>}
            <Button type="button" size="sm" variant="outline" disabled={working||visibleDrafts.length===0}
              onClick={()=>setSelectedDraftIds(previous=>Array.from(new Set([...previous,...visibleDrafts.map(t=>t.id)])))}
              data-testid="select-filtered-drafts">
              Seleccionar borradores filtrados ({visibleDrafts.length})
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={working||selectedDraftIds.length===0}
              onClick={()=>setSelectedDraftIds([])}>Limpiar selección</Button>
            <Button type="button" size="sm" disabled={working||selectedDrafts.length===0}
              onClick={()=>{setBulkPublicationApproved(false);setPublishDialogOpen(true);}}
              data-testid="publish-selected-drafts">
              <Send className="w-3.5 h-3.5 mr-1"/> Publicar seleccionadas ({selectedDrafts.length})
            </Button>
            <Button type="button" size="sm" variant="destructive"
              disabled={working||selectedDrafts.length===0}
              onClick={()=>deleteDrafts(selectedDrafts.map(t=>t.id))}
              data-testid="delete-selected-drafts">
              <Trash2 className="w-3.5 h-3.5 mr-1"/> Eliminar seleccionadas ({selectedDrafts.length})
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] items-start gap-4">
          <div className="min-w-0 space-y-3" data-testid="resource-admin-template-list">
            {loadingTemplates ? <p className="text-sm">Cargando plantillas…</p>
              : templates.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no se han subido plantillas.</p>
              : visibleTemplates.length === 0 ? <p className="text-sm text-muted-foreground">No hay plantillas vigentes o en borrador que coincidan con los filtros. Si buscas versiones anteriores, utiliza «Ver retiradas» o cambia el filtro Estado.</p>
              : (
                <div className="space-y-2"
                  data-testid="resource-admin-scrollable-templates">
                  {catalogPageItems.map(item => (
                    <CommercialTemplateCard key={item.id} template={item}
                      compact selected={previewTemplateId===item.id}
                      onClick={() => setPreviewTemplateId(item.id)}>
                      <Button type="button" size="sm"
                        variant={previewTemplateId===item.id?"default":"outline"}
                        onClick={()=>setPreviewTemplateId(item.id)}
                        data-testid={"resource-preview-"+item.id}>
                        <Eye className="w-3.5 h-3.5 mr-1"/> Vista previa
                      </Button>
                      {item.status === "draft" && (
                        <label className="flex gap-1 items-center text-xs cursor-pointer">
                          <input type="checkbox" checked={selectedDraftIds.includes(item.id)}
                            disabled={working} onChange={event=>toggleDraft(item.id,event.target.checked)}
                            aria-label={"Seleccionar borrador "+item.name}
                            data-testid={"select-resource-"+item.id}/>
                          Seleccionar
                        </label>
                      )}
                      {item.status === "draft" && (
                        <Button type="button" size="sm" variant="outline" disabled={working}
                          onClick={()=>deleteDrafts([item.id])}
                          data-testid={"delete-resource-"+item.id}>Eliminar</Button>
                      )}
                      {item.status === "draft" && (
                        <Button size="sm" disabled={working} onClick={()=>changePublication(item,"publish")}
                          data-testid={"publish-resource-"+item.id}>Publicar</Button>
                      )}
                      {item.status === "published" && (
                        <Button size="sm" variant="outline" disabled={working}
                          onClick={()=>changePublication(item,"retire")}>Retirar</Button>
                      )}
                    </CommercialTemplateCard>
                  ))}
                </div>
              )}
            {visibleTemplates.length>0&&<div className="flex items-center justify-between gap-2 flex-wrap"><span className="text-xs text-muted-foreground">{visibleTemplates.length} versiones · Página {currentCatalogPage+1} de {catalogPageCount}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={currentCatalogPage===0} onClick={()=>setCatalogPage(currentCatalogPage-1)}>Anterior</Button><Button size="sm" variant="outline" disabled={currentCatalogPage+1>=catalogPageCount} onClick={()=>setCatalogPage(currentCatalogPage+1)}>Siguiente</Button></div></div>}
          </div>
          <div className="min-w-0 xl:sticky xl:top-4 rounded-lg border bg-muted/20 p-3 sm:p-4 space-y-3"
            data-testid="resource-admin-preview-panel" aria-live="polite">
            {previewTemplate ? (
              <>
                <div className="flex flex-wrap justify-between gap-2 items-start">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm">Vista previa · {previewTemplate.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Versión {previewTemplate.version} · {previewTemplate.status === "published" ? "Publicada" : previewTemplate.status === "retired" ? "Retirada" : "Borrador"}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="ghost"
                    onClick={() => setPreviewTemplateId(null)}>Cerrar</Button>
                </div>
                {previewTemplate.topic && <p className="text-xs text-muted-foreground">Tema: {previewTemplate.topic}</p>}
                {previewTemplate.status==="draft"&&previewTemplate.import_batch_id && (
                  <Button type="button" variant="outline" size="sm"
                    onClick={()=>selectBatch(previewTemplate.import_batch_id!)}>
                    Seleccionar lote de esta plantilla
                  </Button>
                )}
                <label className="block text-xs font-medium space-y-1">
                  <span>Estilo de esta plantilla · solo Super Admin</span>
                  <select className="block h-9 w-full border rounded-md bg-background px-2 text-sm"
                    aria-label="Clasificar estilo de plantilla"
                    value={previewTemplate.style || "unclassified"}
                    disabled={working}
                    onChange={event=>changeStyle(previewTemplate,event.target.value)}
                    data-testid="resource-admin-style-picker">
                    <option value="unclassified">Sin clasificar</option>
                    {COMMERCIAL_STYLES.map(style=><option key={style.value} value={style.value}>{style.label}</option>)}
                  </select>
                </label>
                {previewTemplate.definition.graphic ? (
                  <GraphicDraftPreview key={previewTemplate.id} template={previewTemplate} />
                ) : (
                  <img className="max-h-[68vh] w-full object-contain rounded-md"
                    alt="Vista previa privada de plantilla"
                    src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(templateSvg(
                      previewTemplate, { displayName: "Broker Ejemplo", whatsapp: "", showPhone: false }
                    ))} />
                )}
              </>
            ) : (
              <div className="min-h-48 flex items-center justify-center text-center text-sm text-muted-foreground px-4">
                Haz clic en «Vista previa» en cualquier plantilla de la izquierda para verla aquí.
              </div>
            )}
          </div>
        </div>
      </div>}
      {section==="sugerencias" && <>
      <div className="rounded-xl border bg-card p-4 space-y-3" data-testid="resource-admin-suggestions">
        <h3 className="font-semibold flex items-center gap-2"><Inbox className="w-4 h-4" /> Sugerencias recibidas</h3>
        <p className="text-xs text-muted-foreground">Solo lectura. Sin estados, asignaciones ni obligación de respuesta.</p>
        {loadingSuggestions ? <p className="text-sm">Cargando sugerencias...</p> : suggestions.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no se recibieron sugerencias.</p> : (
          <div className="space-y-2">
            {suggestions.map(suggestion => (
              <article key={suggestion.id} className="border rounded-lg p-3">
                <p className="text-sm font-medium">
                  {[suggestion.first_name, suggestion.last_name].filter(Boolean).join(" ") || "Usuario"}
                  <span className="text-xs text-muted-foreground font-normal"> · {new Date(suggestion.created_at).toLocaleDateString("es-MX")} · {suggestion.product || "General"} · {suggestion.channel || "Cualquier canal"}</span>
                </p>
                <p className="text-sm mt-1 whitespace-pre-wrap break-words">{suggestion.suggestion}</p>
              </article>
            ))}
          </div>
        )}
      </div>

      </>}
      {section==="prospeccion" && <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2" data-testid="admin-campaign-overview">
        {[
          ["Enlaces emitidos", campaignOverview?.links],
          ["Aperturas de formulario", campaignOverview?.clicks],
          ["Formularios recibidos", campaignOverview?.received],
          ["Vinculados a Clientes", campaignOverview?.linked]
        ].map(([label, count]) => (
          <div className="rounded-lg border p-3" key={String(label)}>
            <p className="text-2xl font-bold">{count ?? "—"}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

        </div>}
      {section==="importar" && <details className="rounded-xl border bg-card p-4" >
        <summary className="cursor-pointer font-medium text-sm">Herramientas técnicas antiguas · edición JSON</summary>
        <div className="mt-4 space-y-3">
      <div className="rounded-xl border bg-card p-4 space-y-3">
        <h3 className="font-semibold flex items-center gap-2"><Upload className="w-4 h-4" /> Subir plantilla estructurada (.json)</h3>
        <p className="text-xs text-muted-foreground">
          Este formato define composición, campos bloqueados y mensajes aprobados. Solo Super Admin puede subir
          y publicar versiones. Las imágenes y videos finales se incorporarán cuando estén aprobados sus archivos creativos.
        </p>
        <input
          type="file"
          accept=".json,application/json"
          data-testid="resource-admin-file"
          aria-label="Seleccionar archivo de plantilla JSON"
          onChange={async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 32_000) return toast({ title: "Archivo demasiado grande (máximo 32 KB)", variant: "destructive" });
            setJson(await file.text());
            event.target.value = "";
          }}
        />
        <label htmlFor="resource-template-json" className="block text-sm font-medium">Definición de plantilla (puedes revisar el JSON antes de guardarlo)</label>
        <Textarea
          id="resource-template-json"
          value={json}
          onChange={e => setJson(e.target.value)}
          rows={12}
          className="font-mono text-xs"
          maxLength={32000}
          data-testid="resource-admin-json"
        />
        <div className="flex flex-wrap gap-2">
          <Button disabled={working} onClick={submitDraft} data-testid="resource-admin-save-draft">
            Guardar nueva versión como borrador
          </Button>
          <Button variant="outline" onClick={() => setJson(JSON.stringify(COM_RES_EXAMPLE, null, 2))}>
            Cargar ejemplo
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Las versiones publicadas no pueden editarse. Para renovar una campaña, sube otra versión con el mismo identificador.</p>
      </div>

        </div>
      </details>}
      <Dialog open={publishDialogOpen} onOpenChange={open=>{
        if(working)return;
        setPublishDialogOpen(open);
        if(!open)setBulkPublicationApproved(false);
      }}>
        <DialogContent className="sm:max-w-lg" data-testid="resource-bulk-publish-dialog">
          <DialogHeader>
            <DialogTitle>Publicar plantillas seleccionadas</DialogTitle>
            <DialogDescription>
              Vas a publicar {selectedDrafts.length} plantilla(s) para brokers y masters
              en una sola operación. Revisa el lote antes de confirmar.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border bg-muted/30 p-3 space-y-1">
              <p className="font-semibold">{selectedDrafts.length} borradores seleccionados</p>
              <p className="text-muted-foreground">
                {replacedPublishedCount} versión(es) publicada(s) del mismo identificador
                pasarán a retiradas. Sus registros y vínculos históricos se conservan.
              </p>
              <ul className="mt-2 max-h-40 overflow-y-auto list-disc pl-5 space-y-1"
                data-testid="resource-bulk-publish-list">
                {selectedDrafts.slice(0,12).map(item=><li key={item.id}>
                  {item.name} · v{item.version}
                </li>)}
                {selectedDrafts.length>12&&<li>Y {selectedDrafts.length-12} más…</li>}
              </ul>
            </div>
            {selectedDrafts.length>200&&<p role="alert" className="text-destructive">
              El límite por operación es de 200 plantillas. Reduce la selección.
            </p>}
            {duplicatedSlugCount>0&&<div role="alert" className="space-y-2 rounded-lg border border-amber-300 p-3">
              <p className="text-amber-900 dark:text-amber-300">
                Seleccionaste varias versiones del mismo identificador.
                Para publicar, debes elegir solo una versión por plantilla.
              </p>
              <Button type="button" size="sm" variant="outline" disabled={working}
                onClick={keepLatestDraftPerTemplate}
                data-testid="resource-bulk-keep-latest">
                Elegir la versión más reciente de cada plantilla
              </Button>
            </div>}
            {typographyPending>0&&<p role="alert" className="text-destructive">
              {typographyPending} arte(s) requieren confirmar su mapa y tipografía.
              Revisa esas plantillas individualmente antes de publicar el lote.
            </p>}
            <p className="text-xs text-muted-foreground">
              La operación es íntegra: si una plantilla no cumple los requisitos
              (por ejemplo, arte sin PNG o estado modificado), no se publicará ninguna.
            </p>
            <label className="flex items-start gap-2 rounded-lg border p-3 cursor-pointer"
              htmlFor="resource-bulk-publish-approval">
              <input id="resource-bulk-publish-approval" type="checkbox"
                checked={bulkPublicationApproved} disabled={working}
                onChange={event=>setBulkPublicationApproved(event.target.checked)}
                data-testid="resource-bulk-publish-approval"/>
              <span>Confirmo que revisé y aprobé comercial y legalmente
                los textos, fotografías, claims, mapas y tipografías
                de todas las plantillas seleccionadas.</span>
            </label>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" type="button" disabled={working}
              onClick={()=>{setPublishDialogOpen(false);setBulkPublicationApproved(false);}}>
              Cancelar
            </Button>
            <Button type="button" disabled={working||!publicationReady||!bulkPublicationApproved}
              onClick={()=>void publishSelectedDrafts()}
              data-testid="confirm-bulk-publish">
              {working?"Publicando…":`Publicar ${selectedDrafts.length} plantillas`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
