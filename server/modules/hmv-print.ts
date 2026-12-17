import {createRequire} from 'node:module'
import PDFDocument from 'pdfkit'
import {areas,physician,frequencyText,type Issue} from '../../shared/hmv/model.js'
import {ApiError} from '../helpers.js'

import {diagnosisLine,personalRows} from '../../shared/hmv/coverage.js'
const resolve=createRequire(import.meta.url).resolve
// A5 proof with its own guide lines. Positions follow the illustration in Anlage 2, p. 51.
export async function testPrint(i:Issue,overlay=false):Promise<Buffer> {
  const {person:p,order:o}=i
  const pdf=new PDFDocument({size:[419.53,595.28],margin:0,info:{Title:'Muster 13 · TEST'}})
  pdf.registerFont('normal',resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'))
  pdf.registerFont('bold',resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'))
  const chunks:Buffer[]=[]
  const result=new Promise<Buffer>((ok,fail)=>{
    pdf.on('data',b=>chunks.push(b)).on('end',()=>ok(Buffer.concat(chunks))).on('error',fail)
  })
  const red='#9F3147'
  function box(x:number,y:number,w:number,h:number) {
    if(!overlay) pdf.rect(x,y,w,h).lineWidth(.45).stroke('#A5B6C2')
  }
  function text(x:number,y:number,w:number,h:number,s:string,size=9,color='#112337',bold=false) {
    if(!s||overlay&&color===red&&!bold) return
    pdf.font(bold?'bold':'normal').fontSize(size).fillColor(color)
    while(size>6 && pdf.heightOfString(s,{width:w})>h) pdf.fontSize(size-=.25)
    if(pdf.heightOfString(s,{width:w})>h) throw new ApiError(422,'Text zu lang für den Testdruck. Bitte Eingaben kürzen.')
    pdf.text(s,x,y,{width:w})
  }
  const label=(x:number,y:number,s:string,w=180)=>text(x,y,w,10,s,6.6,red)
  function check(x:number,y:number,label:string,v:boolean) {
    box(x,y,11,11)
    if(v) text(x+2,y,9,11,'X',9,'#122333',true)
    if(!overlay) text(x+15,y+1,125,17,label,7,red)
  }
  text(13,2,395,10,'TESTDRUCK    /    KEINE GÜLTIGE VERORDNUNG    /    OPENHEALTH',7,red,true)
  box(25,14,227,134)
  label(28,16,'Krankenkasse bzw. Kostenträger')
  label(28,40,'Name, Vorname des Versicherten')
  label(28,101,'Kostenträger');label(100,101,'Versicherten-Nr.');label(193,101,'Status')
  label(28,124,'Betriebsstätte');label(100,124,'Arzt-Nr.');label(179,124,'Datum')
  personalRows(p,o).forEach((value,n)=>{
    const y=[26,49,62,75,88,111,134][n]
    pdf.font('Courier').fontSize(12).fillColor('#112337').text(value,28,y,{lineBreak:false})
  })
  if(!overlay) text(263,15,144,18,'Heilmittelverordnung 13',10,red,true)
  areas.forEach((v,n)=>check(264,43+18*n,v,n===o.area))
  label(25,153,'ICD-10-Code');label(105,153,'Behandlungsrelevante Diagnose(n)')
  o.codes.forEach((_,n)=>{box(25,165+n*18,72,18);text(30,168+n*18,64,14,diagnosisLine(o,n))})
  box(104,165,296,36);text(108,167,288,32,o.diagnosis)
  label(25,207,'Gruppe');text(64,204,38,12,o.group,9)
  label(104,207,'Leitsymptomatik')
  ;(['a','b','c','i'] as const).forEach((s,n)=>check([206,236,266,386][n],204,s==='i'?'':s,o.symptoms.includes(s)))
  label(315,206,'individuell',67)
  box(25,229,375,37);text(29,231,367,32,o.description)
  label(25,276,'Heilmittel nach Maßgabe des Kataloges');label(335,276,'Einheiten')
  for(let n=0;n<3;n++) {box(25,291+n*18,310,18);box(335,291+n*18,65,18)}
  if(o.blank) text(31,295,295,14,'BLANKOVERORDNUNG',9,'#112337',true)
  label(25,348,'Ergänzendes Heilmittel')
  box(25,358,310,18);box(335,358,65,18)
  i.lines.forEach((line,n)=>{
    const y=line.extra?361:294+n*18
    if(o.combo) {
      // Preserve the three row baselines and print the amount on the first row only.
      const font=pdf.font('normal').fontSize(9).fillColor('#112337')
      let remaining=line.title
      const rows=Math.min(3,Math.max(1,Math.ceil(font.widthOfString(remaining)/300)))
      for(let j=0;j<rows;j++) {
        const target=Math.ceil(remaining.length/(rows-j))
        let end=remaining.length
        if(j+1<rows) {
          const left=remaining.lastIndexOf(' ',target)
          const right=remaining.indexOf(' ',target)
          const cut=left>0&&(right===-1||target-left<=right-target)?left:right
          end=cut>0&&Math.abs(cut-target)<target/3?cut:target
        }
        const part=remaining.slice(0,end)
        remaining=remaining.slice(end).trimStart()
        const scale=Math.min(1,300/font.widthOfString(part))
        pdf.save().translate(29,y+18*j).scale(scale,1).text(part,0,0,{lineBreak:false}).restore()
      }
    } else text(29,y,302,14,line.title)
    text(346,y,46,14,line.qty?String(line.qty):'')
  })
  check(25,386,'Therapiebericht',o.report)
  label(126,388,'Hausbesuch');check(178,386,'Ja',o.visit===true);check(216,386,'Nein',o.visit===false)
  label(270,388,'Frequenz')
  text(309,386,90,13,frequencyText(o.frequency))
  check(25,410,'Dringlicher Bedarf in 14 Tagen',o.urgent)
  label(25,430,'Therapieziele, weitere med. Befunde und Hinweise',230)
  box(25,442,230,102);text(29,446,222,94,o.goal)
  box(264,466,136,102)
  text(270,473,124,80,physician+'\nMusterstr. 1\n64283 Darmstadt\nTel. 0211 / 1111111\nFax 0211 / 2222222\nKM@Testpraxis.de',8)
  label(270,556,'Testpraxis · keine Unterschrift')
  text(25,574,376,12,'MUSTER 13   ·   TESTDATEN   ·   '+i.profile+'   ·   '+i.id.slice(0,8),7,red,true)
  pdf.end()
  return result
}
