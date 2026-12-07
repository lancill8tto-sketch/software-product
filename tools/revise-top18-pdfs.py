"""One-time branch-only manual revision. Preserve all original pages and bookmarks."""
from pathlib import Path
import re, html, io, hashlib, json
from pypdf import PdfReader, PdfWriter
import fitz
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.enums import TA_LEFT

root=Path("manuals")
review=Path("review"); review.mkdir(exist_ok=False)
source=(root/"aggiornamento-20261206.html").read_text(encoding="utf-8")
font="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
pdfmetrics.registerFont(TTFont("DV",font))
pdfmetrics.registerFont(TTFont("DV-B","/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))
pdfmetrics.registerFontFamily("DV",normal="DV",bold="DV-B")
blue=colors.HexColor("#174567"); pale=colors.HexColor("#edf4fa")
normal=ParagraphStyle("Body",fontName="DV",fontSize=9.6,leading=13.8,textColor=colors.HexColor("#172c42"),spaceAfter=7)
small=ParagraphStyle("Small",parent=normal,fontSize=8.5,leading=11,spaceAfter=3)
heading=ParagraphStyle("Heading",parent=normal,fontName="DV-B",fontSize=19,leading=24,textColor=blue,spaceAfter=12)
label=ParagraphStyle("Label",parent=normal,fontName="DV-B",fontSize=10.2,leading=14,textColor=blue)
notes={
"it":("Revisione commerciale integrata — 7 dicembre 2026","Da leggere prima del manuale originale. Questo aggiornamento prevale sulle precedenti informazioni commerciali incompatibili. Le pagine operative originali e la loro numerazione interna sono conservate integralmente."),
"en":("Integrated commercial revision — 7 December 2026","Read before the original manual. This revision supersedes conflicting earlier commercial information. Original operational pages and their internal numbering are preserved in full."),
"es":("Revisión comercial integrada — 7 de diciembre de 2026","Leer antes del manual original. Esta revisión prevalece sobre la información comercial anterior incompatible. Se conservan íntegramente las páginas operativas originales y su numeración interna."),
"fr":("Révision commerciale intégrée — 7 décembre 2026","À lire avant le manuel d’origine. Cette révision prévaut sur les informations commerciales antérieures incompatibles. Les pages opérationnelles d’origine et leur numérotation interne sont intégralement conservées."),
"de":("Integrierte kommerzielle Revision — 7. Dezember 2026","Vor dem ursprünglichen Handbuch lesen. Diese Revision ersetzt widersprechende frühere kommerzielle Angaben. Die ursprünglichen Bedienungsseiten und ihre interne Nummerierung bleiben vollständig erhalten.")
}
def plain(s):
    return html.unescape(re.sub(r"<[^>]+>","",s)).strip()
def escape(s):
    return html.escape(s,quote=False)
def render(d,p,path):
    d[p].get_pixmap(matrix=fitz.Matrix(1.3,1.3),alpha=False).save(path)
def signature(p):
    pix=p.get_pixmap(matrix=fitz.Matrix(.65,.65),alpha=False)
    return (p.get_text(),pix.width,pix.height,hashlib.sha256(pix.samples).hexdigest())
def footer(c,doc):
    c.setStrokeColor(blue);c.line(36,38,A4[0]-36,38)
    c.setFont("DV",8);c.setFillColor(blue)
    c.drawString(36,25,"MYTICS Solution | Team Organizer PRO 1.8 | 07/12/2026")
    c.drawRightString(A4[0]-36,25,str(doc.page))
report={}
for lang,(title,note) in notes.items():
    path=root/f"team-organizer-pro-1.8-{lang}.pdf"
    original=path.read_bytes()
    old=fitz.open(stream=original,filetype="pdf")
    assert len(old)==21,(lang,len(old))
    render(old,0,review/f"{lang}-original-cover.png")
    paragraphs=old[1].get_text()+"\n"+old[-3].get_text()
    (review/f"{lang}-original-reference.txt").write_text(paragraphs,encoding="utf-8")
    match=re.search(r'<section id="'+lang+r'"[^>]*>(.*?)</section>',source,re.S)
    assert match,lang
    section=match.group(1)
    story=[Paragraph("MYTICS Solution · Team Organizer PRO 1.8",label),Paragraph(escape(title),heading),Paragraph(escape(note),normal)]
    rows=[]
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>",section,re.S):
        cells=re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>",row,re.S)
        rows.append([Paragraph(escape(plain(cell)),small) for cell in cells])
    assert len(rows)==4 and all(len(r)==4 for r in rows)
    table=Table(rows,colWidths=[70,174,94,153],repeatRows=1,hAlign="LEFT")
    table.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),pale),("BOX",(0,0),(-1,-1),.5,colors.HexColor("#b9cddd")),("INNERGRID",(0,0),(-1,-1),.4,colors.HexColor("#d5e0ea")),("VALIGN",(0,0),(-1,-1),"TOP"),("LEFTPADDING",(0,0),(-1,-1),7),("RIGHTPADDING",(0,0),(-1,-1),7),("TOPPADDING",(0,0),(-1,-1),6),("BOTTOMPADDING",(0,0),(-1,-1),6)]))
    story.extend([Spacer(1,5),table,Spacer(1,10)])
    for item in re.findall(r"<p[^>]*>(.*?)</p>",section,re.S):
        if ".pdf" in item:continue
        txt=plain(item)
        if txt:
            txt=txt.replace("Paddle.net · Refund policy","Paddle.net · https://www.paddle.com/legal/refund-policy")
            story.append(Paragraph(escape(txt),normal))
    story.append(Paragraph('<link href="https://myticssolution.com/team-organizer-pro/termini/">https://myticssolution.com/team-organizer-pro/termini/</link><br/><link href="https://myticssolution.com/team-organizer-pro/privacy/">https://myticssolution.com/team-organizer-pro/privacy/</link><br/><link href="https://myticssolution.com/team-organizer-pro/cookie/">https://myticssolution.com/team-organizer-pro/cookie/</link><br/><link href="https://myticssolution.com/rimborsi/team-organizer-pro/">https://myticssolution.com/rimborsi/team-organizer-pro/</link>',small))
    b=io.BytesIO()
    SimpleDocTemplate(b,pagesize=A4,leftMargin=48,rightMargin=48,topMargin=36,bottomMargin=50,title=title,author="MYTICS Solution").build(story,onFirstPage=footer,onLaterPages=footer)
    update=b.getvalue()
    front=fitz.open(stream=update,filetype="pdf")
    assert 1<=len(front)<=2,(lang,len(front))
    for i in range(len(front)):
        assert front[i].get_text().strip()
        render(front,i,review/f"{lang}-update-{i+1}.png")
    writer=PdfWriter()
    writer.append(PdfReader(io.BytesIO(update)),import_outline=False)
    writer.append(PdfReader(io.BytesIO(original)),import_outline=True)
    writer.add_metadata({"/Title":"Team Organizer PRO 1.8 - "+title,"/Author":"MYTICS Solution"})
    result=io.BytesIO(); writer.write(result)
    revised=result.getvalue()
    final=fitz.open(stream=revised,filetype="pdf")
    assert len(final)==len(old)+len(front)
    for i in range(len(old)):
        assert signature(old[i])==signature(final[i+len(front)]),(lang,"original page modified",i)
    for i in range(len(front)):
        assert signature(front[i])==signature(final[i]),(lang,"revision page modified",i)
    path.write_bytes(revised)
    report[lang]={"old_pages":len(old),"revision_pages":len(front),"total_pages":len(final),"sha256":hashlib.sha256(revised).hexdigest()}
    print(lang,report[lang],flush=True)
(review/"report.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
