import {canonical,cents,ownSignCategory} from './model.ts';

export const SIGN_RULE='camara.ceap.source-sign.v1';
// The owner's decision covers one collection only: October to December 2026.
export const signRuleAllowed=(year:number,months:number[])=>year===2026&&months.every(m=>m===10||m===11||m===12);
// Repaid tickets and aircraft rental are ordinary expenses: none of the published 2023 to 2026 records is negative.
const ORDINARY=new Set(['PASSAGEM AÉREA - REEMBOLSO','LOCAÇÃO OU FRETAMENTO DE AERONAVES']);
export type SignShape='restore'|'excluded'|'no-glosa'|null;
// The Câmara reports these months with a positive document and a negative net. Refunds (negative document) never match.
export function signShape(raw:any,kind:'annual'|'api'):SignShape{
  const annual=kind==='annual',money=(v:unknown)=>v===null||v===undefined||String(v).trim()===''?null:cents(String(v).trim().replace(',','.'));
  try{
    const face=money(annual?raw.vlrDocumento:raw.valorDocumento),glosa=money(annual?raw.vlrGlosa:raw.valorGlosa),net=money(annual?raw.vlrLiquido:raw.valorLiquido);
    if(face===null||net===null||face<=0||net>=0)return null;
    const category=String(annual?raw.txtDescricao:raw.tipoDespesa),own=!ORDINARY.has(category)&&ownSignCategory(category);
    if(glosa===null)return own?null:'no-glosa';
    if(glosa<0||face-glosa<=0||-net>face-glosa)return null;
    return own?'excluded':'restore';
  }catch{return null;}
}
export const restoreSign=(raw:any,kind:'annual'|'api'):any=>kind==='annual'?{...raw,vlrLiquido:String(raw.vlrLiquido).trim().replace('-','')}:{...raw,valorLiquido:-raw.valorLiquido};
// Why a month cannot be restored. Rows that differ only in the sign would become one indistinguishable pair.
export function signHold(annual:any[],api:any[]):string|null{
  const sides=[['annual',annual],['api',api]] as const,shapes=sides.flatMap(([kind,rows])=>rows.map(raw=>signShape(raw,kind)));
  if(shapes.includes('excluded'))return 'source-sign-excluded-category';
  if(shapes.includes('no-glosa'))return 'source-sign-missing-glosa';
  const distinct=(rows:any[])=>new Set(rows.map(canonical)).size;
  return sides.some(([kind,rows])=>distinct(rows)!==distinct(rows.map(raw=>signShape(raw,kind)==='restore'?restoreSign(raw,kind):raw)))?'source-sign-collision':null;
}
