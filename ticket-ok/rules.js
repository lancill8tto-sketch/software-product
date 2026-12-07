"use strict";
const ticketRules=(function makeRules(){
const national="https://www.salute.gov.it/new/it/news-e-media/notizie/pubblicato-il-nuovo-piano-nazionale-governo-liste-di-attesa-2026-2028/";
const hospital="https://www.salute.gov.it/new/it/pubblicazione/piano-nazionale-di-governo-delle-liste-di-attesa-il-triennio-2026-2028/";
const contacts={
 cup:{name:"Coordinamento CUP ASP Palermo",email:"coordinamentocup@asppalermo.org",source:"https://www.asppalermo.org/amministrazione/unita_organizzativa/coordinamento-cup/"},
 tutela:{name:"Percorso di tutela ASP Palermo",email:"reclami@asppalermo.org",source:"https://www.asppalermo.org/novita/percorso-di-tutela-lasp-di-palermo-garantisce-tempi-certi-per-le-prestazioni-specialistiche/",form:"https://www.asppalermo.org/documento_pubblico/modulo-di-richiesta-di-accesso-al-percorso-di-tutela/"},
 urp:{name:"URP ASP Palermo",email:"urp@asppalermo.org",phone:"0918286815",source:"https://www.asppalermo.org/amministrazione/unita_organizzativa/u-r-p/"}
};
const checked="2026-12-07";
function date(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const t=Date.parse(v+"T00:00:00Z");return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?t:null}
function assess(x){
 const territorial=typeof ticketTerritoryInfo==="function"?ticketTerritoryInfo(x):null;
 const r={status:"Non verificabile",days:null,reference:null,source:null,regionalStatus:"Vigenza e applicabilità territoriale non convalidate",territorial,commercialAllowed:false,checked,contacts:[],drafts:[]};
 const outpatient=["first","diagnostic"].includes(x.category),inpatient=["surgery","hospital"].includes(x.category);
 if(!outpatient&&!inpatient)return {...r,reason:"Categoria non coperta dal confronto nazionale di questa versione."};
 const a=date(outpatient?x.booking:x.listing),b=date(x.appointment);
 if(a===null||b===null||b<a)return {...r,reason:"Date mancanti o non coerenti."};
 r.days=(b-a)/86400000;
 if(a<date("2026-09-22"))return {...r,reason:"Periodo anteriore alla base normativa prudenziale di questa versione."};
 if(x.ssn!=="Sì"||x.firstAccess!=="Sì"&&outpatient||x.noExceptions!=="Sì")return {...r,reason:"Verificare regime SSN, primo accesso (se ambulatoriale), offerte alternative e variazioni di priorità."};
 if(outpatient){
 r.source=national;
 if(x.priority==="U")return {...r,reason:"Per la classe U servono orari esatti; non usare un calcolo a giorni. Rivolgersi ai canali sanitari competenti."};
 r.reference=({B:10,D:x.category==="first"?30:60,P:120})[x.priority]??null;
 }else{
 r.source=hospital;
 // D uses calendar months rather than a fixed 365-day approximation; leave pending direct PDF validation.
 if(x.surgical==="D")return {...r,reason:"Classe D: riferimento in mesi di calendario; verifica specifica non ancora abilitata."};
 r.reference=({A:30,B:60,C:180})[x.surgical]??null;
 }
 if(r.reference===null||typeof r.reference!=="number")return {...r,reason:"Priorità non verificata."};
 r.status=r.days>r.reference?"Scostamento dal riferimento nazionale":"Nessuno scostamento aritmetico dal riferimento nazionale";
 r.reason="Confronto orientativo di dati dichiarati; non accerta un illecito né esaurisce le regole territoriali.";
 if(x.region==="Sicilia"&&x.authority==="ASP Palermo"&&outpatient&&r.days>r.reference){
 r.contacts=[contacts.cup,contacts.tutela,contacts.urp];
 const detail="Nella simulazione la richiesta risale al "+x.booking+" e la data proposta è "+x.appointment+". Il confronto nazionale mostra "+r.days+" giorni rispetto a "+r.reference+".";
 r.drafts=[
 {office:"CUP",subject:"Richiesta di verifica della prenotazione",body:"FACSIMILE — NON INVIARE. "+detail+" Si chiede di verificare la prenotazione e le eventuali disponibilità alternative."},
 {office:"Percorso di tutela",subject:"Richiesta informazioni sul percorso di tutela",body:"FACSIMILE — NON INVIARE. "+detail+" Si chiede di indicare se ricorrono le condizioni per la procedura di tutela e quali documenti occorrono."},
 {office:"URP",subject:"Richiesta chiarimenti amministrativi",body:"FACSIMILE — NON INVIARE. Si chiede orientamento sulle procedure di segnalazione del disservizio e sulle modalità di riscontro."}
 ];
 }
 return r;
}
function report(x,r){return ["TICKET OK - MYTICS Solution","FACSIMILE GRATUITO - NON INVIARE - DATI INVENTATI","Territorio: "+x.region,"Prestazione: "+x.category,"Azienda dichiarata: "+(x.authority||"Non indicata"),"Intervallo aritmetico: "+(r.days===null?"Non verificabile":r.days+" giorni"),"Riferimento nazionale: "+(r.reference===null?"Non verificabile":r.reference+" giorni"),"Esito: "+r.status,r.reason,"Copertura territoriale: "+r.regionalStatus,"Fonte controllata: "+r.checked,...(r.source?[r.source]:[]),...(r.territorial?["Repertorio territoriale: "+r.territorial.act,r.territorial.note,"Canale indicativo: "+r.territorial.channel,r.territorial.routeStatus,"Fonte istituzionale: "+r.territorial.url,"Data di indicizzazione: "+r.territorial.checked,...(r.territorial.extra?["Fonte aggiuntiva: "+r.territorial.extra]:[])]:[]),...r.contacts.flatMap(c=>[c.name+" - "+c.email,c.source,...(c.form?[c.form]:[])]),...r.drafts.flatMap(d=>[d.office+" - "+d.subject,d.body]),"Pagamento e invio email non attivi. Nessun accertamento legale o clinico."];}
return {assess,report};
})();
