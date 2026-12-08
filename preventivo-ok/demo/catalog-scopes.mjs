// Distinct IDs; never fall back from a province to a regional average.
export const TUSCANY_PROVINCES=Object.freeze([["arezzo","Arezzo"],["firenze","Firenze"],["grosseto","Grosseto"],["livorno","Livorno"],["lucca","Lucca"],["massa-carrara","Massa Carrara"],["pisa","Pisa"],["pistoia","Pistoia"],["prato","Prato"],["siena","Siena"]]);
export function scopedRecords(records){
 if(!Array.isArray(records))return [];
 return records.flatMap(r=>{
  if(r.id!=="toscana")return [r];
  const years=[...new Set(String(r.source_edition??"").match(/\b20\d{2}\b/g)||[])],year=years.length===1?years[0]:null;
  // A region-wide clearance may not promote one province on an incomplete or ambiguous set.
  const matching=slug=>year?(r.latest_downloads||[]).filter(s=>s.kind==="institutional"&&s.result==="downloaded"&&typeof s.url==="string"&&s.url.toLowerCase().endsWith("/"+year+"-"+slug+"-csv.zip")):[];
  const complete=TUSCANY_PROVINCES.every(([slug])=>matching(slug).length===1);
  return TUSCANY_PROVINCES.map(([slug,name])=>{
   const matches=matching(slug);
   return {...r,id:"toscana-"+slug,name:"Toscana — "+name,parent_id:"toscana",province:slug,status:complete&&r.status==="official"?"official":"blocked",latest_downloads:matches};
  });
 });
}
export function scopeById(records,id){return scopedRecords(records).find(x=>x.id===id)||null}
