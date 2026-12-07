import {readFile} from "node:fs/promises";
import {reportHtml} from "./template.mjs";
// Called in a private, isolated rendering service after P05 authorization, not a public endpoint.
export async function renderPdf(browser,model){
 const [css,logo]=await Promise.all([readFile(new URL("./report.css",import.meta.url),"utf8"),readFile(new URL("../../../mytics-logo.webp",import.meta.url))]);
 const page=await browser.newPage({javaScriptEnabled:false});
 try{
  await page.route("**/*",route=>route.abort());
  await page.setContent(reportHtml(model,css,"data:image/webp;base64,"+logo.toString("base64")),{waitUntil:"load"});
  await page.emulateMedia({media:"print"});
  return await page.pdf({preferCSSPageSize:true,printBackground:true,displayHeaderFooter:true,headerTemplate:"<span></span>",footerTemplate:'<div style="font:9px Arial;color:#40556a;width:100%;padding:0 14mm;display:flex;justify-content:space-between"><span>MYTICS Solution · PREVENTIVO OK</span><span>Pagina <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>'});
 }finally{await page.close()}
}
