import {defaultDirectoryFilters,filterDirectory} from "../../client/src/lib/globalDirectory";
const users=[{id:"m",firstName:"Álvaro",role:"master_broker"},{id:"b",firstName:"José",lastName:"Pérez",role:"broker",masterBrokerId:"m",registrationStatus:"registered"},{id:"c",firstName:"Ana",role:"broker",registrationStatus:"pending"}];
test("búsqueda sin acentos y afiliación combinada",()=>expect(filterDirectory(users,{...defaultDirectoryFilters,search:"jose perez",master:"m"},undefined).map(u=>u.id)).toEqual(["b"]));
test("actividad desconocida no equivale a inactividad",()=>expect(filterDirectory(users,{...defaultDirectoryFilters,activity:"no"},undefined)).toEqual([]));
test("directos excluye a los Masters",()=>expect(filterDirectory(users,{...defaultDirectoryFilters,network:"direct"},undefined).map(u=>u.id)).toEqual(["c"]));
