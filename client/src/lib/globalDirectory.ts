export type DirectoryUser = { id: string; firstName?: string | null; lastName?: string | null; email?: string | null; brandName?: string | null; customRoleTitle?: string | null; role?: string | null; registrationStatus?: string | null; status?: string | null; isActive?: boolean | null; masterBrokerId?: string | null; accessStatus?: string | null; accessStatusExpiresAt?: string | Date | null; lastAccessAt?: string | null; createdAt?: string | Date | null; };
export const directoryRoleLabels: Record<string,string> = { super_admin: "Super Admin", admin: "Administrador", master_broker: "Master Broker", broker: "Broker" };
export const defaultDirectoryFilters = { search:"", role:"all", registration:"all", status:"all", network:"all", master:"all", access:"all", activity:"all", expiry:"all", lastAccess:"all", sort:"name" };
export const normalizeDirectoryText = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function filterDirectory<T extends DirectoryUser>(users: T[], f: typeof defaultDirectoryFilters, activity: ReadonlySet<string> | undefined, now = Date.now()): T[] {
  const masters = new Map(users.map(u=>[u.id, u]));
  return users.filter(u=>{
    const master=u.masterBrokerId?masters.get(u.masterBrokerId):undefined;
    const hay=normalizeDirectoryText([u.firstName,u.lastName,u.email,u.brandName,u.customRoleTitle,master?.firstName,master?.lastName,master?.email].filter(Boolean).join(" "));
    const status=u.status || (u.isActive===false?"inactive":"active");
    const days=(v: string | Date | null | undefined)=>v?(new Date(v).getTime()-now)/86400000:NaN;
    return normalizeDirectoryText(f.search).split(/\s+/).every(word=>hay.includes(word))
      && (f.role==="all"||u.role===f.role)
      && (f.registration==="all"||u.registrationStatus===f.registration)
      && (f.status==="all"||status===f.status)
      && (f.network==="all"||u.role==="broker"&&(f.network==="direct"?!u.masterBrokerId:!!u.masterBrokerId))
      && (f.master==="all"||u.masterBrokerId===f.master)
      && (f.access==="all"||(u.accessStatus||"free")===f.access)
      && (f.activity==="all"||!!activity&&(f.activity==="yes"?activity.has(u.id):!activity.has(u.id)))
      && (f.expiry==="all"||(f.expiry==="soon"?days(u.accessStatusExpiresAt)>=0&&days(u.accessStatusExpiresAt)<=30:f.expiry==="expired"?days(u.accessStatusExpiresAt)<0:!u.accessStatusExpiresAt))
      && (f.lastAccess==="all"||(f.lastAccess==="never"?!u.lastAccessAt:!!u.lastAccessAt&&days(u.lastAccessAt)<-30));
  }).sort((a,b)=>f.sort==="recent"?(new Date(b.createdAt||0).getTime()-new Date(a.createdAt||0).getTime()):f.sort==="access"?(new Date(b.lastAccessAt||0).getTime()-new Date(a.lastAccessAt||0).getTime()):[a.firstName,a.lastName,a.email].filter(Boolean).join(" ").localeCompare([b.firstName,b.lastName,b.email].filter(Boolean).join(" "),"es-MX"));
}
