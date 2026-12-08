// Public territory selection uses distinct IDs; never fall back from a province to a regional average.
export const TUSCANY_PROVINCES=Object.freeze([["arezzo","Arezzo"],["firenze","Firenze"],["grosseto","Grosseto"],["livorno","Livorno"],["lucca","Lucca"],["massa-carrara","Massa Carrara"],["pisa","Pisa"],["pistoia","Pistoia"],["prato","Prato"],["siena","Siena"]]);
export function scopedRecords(records){
 if(!Array.isArray(records))return [];
 return records.flatMap(r=>{
  if(r.id!=="toscana")return [r];
  return TUSCANY_PROVINCES.map(([slug,name])=>{
   const tail="/2026-"+slug+"-csv.zip";
   const matches=(r.latest_downloads||[]).filter(s=>s.kind==="institutional"&&s.result==="downloaded"&&typeof s.url==="string"&&s.url.toLowerCase().endsWith(tail));
   return {...r,id:"toscana-"+slug,name:"Toscana — "+name,parent_id:"toscana",province:slug,status:matches.length===1&&r.status==="official"?"official":"blocked",latest_downloads:matches};
  });
 });
}
export function scopeById(records,id){return scopedRecords(records).find(x=>x.id===id)||null}
