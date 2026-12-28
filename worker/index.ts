import {servePoll,type PollEnv} from './polls.ts';
import {NEWS_HEADERS,NEWS_KEY,newsTime} from './news.ts';

type Assets={fetch(request:Request):Promise<Response>};

const APP_ROUTE=/^\/(deputado\/[^/.]+|senador\/[^/.]+|estado\/[A-Za-z]{2}|partido\/[^/.]+)\/?$/;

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
async function slugRedirect(request:Request,assets:Assets,url:URL):Promise<Response|null>{
  if(request.method!=='GET'&&request.method!=='HEAD')return null;
  const match=/^\/(deputado|senador)\/(\d+)\/?$/.exec(url.pathname);
  if(!match)return null;
  const [,kind,id]=match;
  try{
    const response=await assets.fetch(new Request(new URL('/slugs.json',request.url)));
    if(response.status!==200)return null;
    const map=await response.json();
    const section=map?.[kind];
    if(!section||typeof section!=='object'||Array.isArray(section)||!Object.hasOwn(section,id))return null;
    const slug=section[id];
    if(typeof slug!=='string'||!/^[a-z0-9-]*$/.test(slug))return null;
    return new Response(null,{status:301,headers:{Location:`/${kind}/${id}-${slug}${url.search}`,'Cache-Control':'public, max-age=3600'}});
  }catch{return null;}
}
// The app corrects old slugs and lowercase UFs, or shows its own "não encontrado" message; the 404 keeps search engines from indexing it.
export async function serve(request:Request,assets:Assets):Promise<Response>{
  const url=new URL(request.url);
  if(url.pathname.startsWith('/data/'))return serveData(request,assets);
  const response=await assets.fetch(request);
  if(response.status!==404)return response;
  const redirect=await slugRedirect(request,assets,url);
  if(redirect)return redirect;
  if((request.method==='GET'||request.method==='HEAD')&&APP_ROUTE.test(url.pathname))return withAsset(request,assets,'/');
  return withAsset(request,assets,'/404');
}
type News={get(key:string):Promise<string|null>};
async function assetNewsTime(url:string,assets:Assets):Promise<number>{
  try{
    const response=await assets.fetch(new Request(url));
    return response.status===200?Date.parse((await response.json()).generatedAt):NaN;
  }catch{return NaN;}
}
export async function serveNews(request:Request,env:{ASSETS:Assets;NEWS?:News}):Promise<Response>{
  if(env.NEWS&&(request.method==='GET'||request.method==='HEAD')){
    try{
      const body=await env.NEWS.get(NEWS_KEY),time=body===null?null:newsTime(body);
      // A deploy can carry a newer collection than the last one published.
      if(time!==null&&!(await assetNewsTime(request.url,env.ASSETS)>time))
        return new Response(request.method==='HEAD'?null:body,{headers:NEWS_HEADERS});
    }catch{}
  }
  return serve(request,env.ASSETS);
}
type Visits={writeDataPoint(point:{blobs:string[];indexes:string[];doubles:number[]}):void};
type Env=PollEnv&{VISITS?:Visits;NEWS?:News};
const BOT=/bot|crawl|spider|headless/i;
const IP_HOST=/^[\d.]+$|^\[/;
// Cloud and hosting networks: AWS, Google Cloud, Azure, Oracle, DigitalOcean, Linode/Akamai, Vultr, Hetzner, OVH, Contabo, Alibaba, Tencent, Huawei Cloud.
const DATACENTER_ASNS=new Set([16509,14618,15169,396982,8075,31898,14061,63949,20473,24940,16276,51167,45102,132203,45090,136907]);
function referrerHost(request:Request,url:URL):string{
  try{
    const host=new URL(request.headers.get('referer')??'').hostname;
    return host===url.hostname||IP_HOST.test(host)?'':host;
  }catch{return '';}
}
export function trackVisit(request:Request,response:Response,env:{VISITS?:Visits}):void{
  try{
    const url=new URL(request.url);
    if(request.method!=='GET'||response.status!==200||url.pathname.startsWith('/api/')||url.pathname.startsWith('/data/')||url.pathname.startsWith('/embed/'))return;
    if(!(response.headers.get('content-type')??'').toLowerCase().startsWith('text/html'))return;
    const cf=(request as Request&{cf?:{country?:string;asn?:number;botManagement?:{verifiedBot?:boolean}}}).cf;
    const fetchMode=request.headers.get('sec-fetch-mode');
    const bot=cf?.botManagement?.verifiedBot===true||BOT.test(request.headers.get('user-agent')??'')
      ||(typeof cf?.asn==='number'&&DATACENTER_ASNS.has(cf.asn))
      ||!(request.headers.get('accept-language')??'').trim()
      ||(fetchMode!==null&&fetchMode!=='navigate');
    const utm=Array.from(url.searchParams.get('utm_source')??'').slice(0,40).join('');
    env.VISITS?.writeDataPoint({
      blobs:[url.pathname,cf?.country||'XX',referrerHost(request,url),utm,bot?'bot':'human'],
      indexes:[url.pathname.slice(0,96)],doubles:[1]});
  }catch{}
}
const EMBED_CSP="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors *; sandbox allow-popups allow-popups-to-escape-sandbox";
export async function serveEmbed(request:Request,assets:Assets):Promise<Response>{
  const response=await assets.fetch(request);
  const headers=new Headers(response.headers);
  headers.set('Content-Security-Policy',EMBED_CSP);headers.delete('X-Frame-Options');
  if(response.status===200||response.status===304)return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  headers.set('Cache-Control','no-store');headers.set('Content-Type','text/plain; charset=utf-8');
  return new Response(request.method==='HEAD'?null:'Não encontrado',{status:404,headers});
}
export default {fetch:async(request:Request,env:Env)=>{
  const path=new URL(request.url).pathname;
  if(path.startsWith('/api/enquetes/'))return servePoll(request,env);
  if(path==='/news.json')return serveNews(request,env);
  const response=path.startsWith('/embed/')?await serveEmbed(request,env.ASSETS):await serve(request,env.ASSETS);
  trackVisit(request,response,env);
  return response;
}};
