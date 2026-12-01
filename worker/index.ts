import {servePoll,type PollEnv} from './polls.ts';

type Assets={fetch(request:Request):Promise<Response>};

const APP_ROUTE=/^\/(deputado\/[^/.]+|senador\/[^/.]+|estado\/[A-Za-z]{2})\/?$/;

// Content-addressed files are immutable, but a missing one must never be cached under that rule.
export async function serveData(request:Request,assets:Assets):Promise<Response>{
  const response=await assets.fetch(request);
  if(response.status<400)return response;
  return noStore(response);
}
function noStore(response:Response):Response{
  const headers=new Headers(response.headers);headers.set('Cache-Control','no-store');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
async function withAsset(request:Request,assets:Assets,path:string):Promise<Response>{
  const page=await assets.fetch(new Request(new URL(path,request.url)));
  return noStore(new Response(request.method==='HEAD'?null:page.body,{status:404,headers:page.headers}));
}
// The app corrects old slugs and lowercase UFs, or shows its own "não encontrado" message; the 404 keeps search engines from indexing it.
export async function serve(request:Request,assets:Assets):Promise<Response>{
  const url=new URL(request.url);
  if(url.pathname.startsWith('/data/'))return serveData(request,assets);
  const response=await assets.fetch(request);
  if(response.status!==404)return response;
  if((request.method==='GET'||request.method==='HEAD')&&APP_ROUTE.test(url.pathname))return withAsset(request,assets,'/');
  return withAsset(request,assets,'/404');
}
type Visits={writeDataPoint(point:{blobs:string[];indexes:string[];doubles:number[]}):void};
type Env=PollEnv&{VISITS?:Visits};
const BOT=/bot|crawl|spider|headless/i;
const IP_HOST=/^[\d.]+$|^\[/;
function referrerHost(request:Request,url:URL):string{
  try{
    const host=new URL(request.headers.get('referer')??'').hostname;
    return host===url.hostname||IP_HOST.test(host)?'':host;
  }catch{return '';}
}
export function trackVisit(request:Request,response:Response,env:{VISITS?:Visits}):void{
  try{
    const url=new URL(request.url);
    if(request.method!=='GET'||response.status!==200||url.pathname.startsWith('/api/')||url.pathname.startsWith('/data/'))return;
    if(!(response.headers.get('content-type')??'').toLowerCase().startsWith('text/html'))return;
    const cf=(request as Request&{cf?:{country?:string;botManagement?:{verifiedBot?:boolean}}}).cf;
    const bot=cf?.botManagement?.verifiedBot===true||BOT.test(request.headers.get('user-agent')??'');
    const utm=Array.from(url.searchParams.get('utm_source')??'').slice(0,40).join('');
    env.VISITS?.writeDataPoint({
      blobs:[url.pathname,cf?.country||'XX',referrerHost(request,url),utm,bot?'bot':'human'],
      indexes:[url.pathname.slice(0,96)],doubles:[1]});
  }catch{}
}
export default {fetch:async(request:Request,env:Env)=>{
  if(new URL(request.url).pathname.startsWith('/api/enquetes/'))return servePoll(request,env);
  const response=await serve(request,env.ASSETS);
  trackVisit(request,response,env);
  return response;
}};
