import React from "react";
import {createRoot} from "react-dom/client";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import PendingRequests from "../../client/src/pages/PendingRequests";
import {Toaster} from "../../client/src/components/ui/toaster";
const date="2026-12-01T12:00:00Z";
const client={id:"qa-client",type:"fisica_empresarial",firstName:"Cliente",lastName:"QA"};
const request={id:"qa-request",clientId:client.id,client,brokerId:"qa-master",requestedAmount:500000,status:"dispersed",createdAt:date,updatedAt:date,purpose:"QA"};
const target:any={id:"qa-target",requestId:request.id,request,client,financialInstitutionId:"qa-fin",institution:{id:"qa-fin",name:"Financiera QA"},productTemplate:{id:"qa-product",name:"Crédito Simple"},status:"dispersed",isWinner:true,creditId:"qa-credit",isDisbursementConfirmed:false,disbursementStatus:"reported",institutionProposal:{approvedAmount:500000,interestRate:20,term:12},dispersedAt:date,createdAt:date};
const calls:any[]=[];let attempts=0;
(window as any).qaCalls=calls;
const reply=(data:any,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json"}});
window.fetch=async(input:any,init?:RequestInit)=>{
 const url=new URL(String(input),window.location.href).pathname,method=init?.method||"GET";
 const body=init?.body?JSON.parse(String(init.body)):null;
 calls.push({url,method,body});
 if(url==="/api/credit-submission-targets"&&method==="GET")return reply([target]);
 if(url==="/api/commissions"&&method==="GET")return reply(target.isDisbursementConfirmed?[{id:"qa-commission",creditId:"qa-credit",status:"pending",amount:"6750",commissionType:"apertura"}]:[]);
 if(url==="/api/credit-submission-targets/qa-target/confirm-disbursement"&&method==="POST"){
  attempts++;
  if(attempts===1)return reply({message:"Error simulado QA"},409);
  target.isDisbursementConfirmed=true;target.disbursementStatus="confirmed";
  return reply({message:"Desembolso confirmado QA"});
 }
 throw Error("Unexpected QA fetch "+method+" "+url);
};
const qc=new QueryClient({defaultOptions:{queries:{retry:false,queryFn:async({queryKey})=>(await fetch(String(queryKey[0]))).json()},mutations:{retry:false}}});
createRoot(document.getElementById("root")!).render(<QueryClientProvider client={qc}><PendingRequests/><Toaster/></QueryClientProvider>);
