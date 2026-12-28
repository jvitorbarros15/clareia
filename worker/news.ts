// Kept out of the entry module: workerd rejects an entry that exports anything but handlers, such as these constants.
export const NEWS_KEY='news.json',NEWS_MAX_BYTES=64*1024;
const NEWS_MAX_AGE=72*3600e3;
// _headers does not apply to a response built here, so the security headers of its /* block are repeated; a test keeps them equal.
export const NEWS_HEADERS={
  'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=300',
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'self'; script-src 'self' https://static.cloudflareinsights.com https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self' https://cloudflareinsights.com; frame-src https://challenges.cloudflare.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Strict-Transport-Security':'max-age=31536000; includeSubDomains',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
};
const text=(value:unknown):value is string=>typeof value==='string'&&value.trim().length>0;
const newsItem=(item:any)=>!!item&&[item.topic,item.title,item.outlet,item.url,item.publishedAt].every(text)&&item.url.startsWith('https://')
  &&Number.isFinite(Date.parse(item.publishedAt))&&Array.isArray(item.outlets)&&item.outlets.every(text)&&new Set(item.outlets).size>=2;
// The generatedAt of a publication the site can show, or null. The publisher refuses to write what this refuses to serve.
// An empty list is valid: it hides the strip, also when the file of the last deploy still has items.
export function newsTime(body:string,now=Date.now()):number|null{
  try{
    if(new TextEncoder().encode(body).length>NEWS_MAX_BYTES)return null;
    const feed=JSON.parse(body);
    const time=text(feed?.generatedAt)?Date.parse(feed.generatedAt):NaN;
    if(!(now-time<=NEWS_MAX_AGE&&time-now<=3600e3))return null;
    return Array.isArray(feed.items)&&feed.items.length!==1&&feed.items.length<=6&&feed.items.every(newsItem)?time:null;
  }catch{return null;}
}
