import React from "react";
import {createRoot} from "react-dom/client";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import Commissions from "../../client/src/pages/Commissions";
const commission={id:"qa-commission",brokerId:"qa-master",masterBrokerId:"qa-master",creditId:"qa-credit",status:"generated",commissionType:"apertura_parcial_1",amount:"17500.00",brokerShare:"7500.00",masterBrokerShare:"7500.00",appShare:"10000.00",payoutAmount:7500,createdAt:"2026-12-03T12:00:00Z",client:{firstName:"Cliente",lastName:"QA"},credit:{id:"qa-credit",amount:"600000"},broker:{id:"qa-master",firstName:"Master",lastName:"QA"},financialInstitution:{name:"Financiera QA"},effectiveBeneficiary:{name:"Master QA"},economics:{isMasterDirect:true,baseDisbursedAmount:500000,brokerShare:0,masterShare:7500,networkShare:7500,payoutAmount:7500,brokerRate:null,masterRate:1.5,networkRate:1.5,grossAmount:17500,platformShare:10000,financialInstitutionRate:3.5,platformRate:2,reconciled:true,versionNumber:3}};
(window as any).qaCalls=[];
window.fetch=async(input:any,init?:RequestInit)=>{
 const url=new URL(String(input),window.location.href).pathname;
 (window as any).qaCalls.push({url,method:init?.method||"GET"});
 return new Response(JSON.stringify(url==="/api/commissions"?[commission]:[]),{headers:{"Content-Type":"application/json"}});
};
const qc=new QueryClient({defaultOptions:{queries:{retry:false,queryFn:async({queryKey})=>(await fetch(String(queryKey[0]))).json()},mutations:{retry:false}}});
createRoot(document.getElementById("root")!).render(<QueryClientProvider client={qc}><Commissions/></QueryClientProvider>);
