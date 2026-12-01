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
const EMBED_CSP="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors *; sandbox allow-popups allow-popups-to-escape-sandbox";
export async function serveEmbed(request:Request,assets:Assets):Promise<Response>{
  const response=await assets.fetch(request);
  const headers=new Headers(response.headers);
  headers.set('Content-Security-Policy',EMBED_CSP);headers.delete('X-Frame-Options');
  if(response.status===200||response.status===304)return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  headers.set('Cache-Control','no-store');headers.set('Content-Type','text/plain; charset=utf-8');
  return new Response(request.method==='HEAD'?null:'Não encontrado',{status:404,headers});
}
export default {fetch:(request:Request,env:PollEnv)=>{
  const path=new URL(request.url).pathname;
  if(path.startsWith('/api/enquetes/'))return servePoll(request,env);
  if(path.startsWith('/embed/'))return serveEmbed(request,env.ASSETS);
  return serve(request,env.ASSETS);
}};
