import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PAGES} from '../src/prerender.ts';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const NAMES:Record<string,string> = {AC:'do Acre',AL:'de Alagoas',AM:'do Amazonas',AP:'do Amapá',BA:'da Bahia',CE:'do Ceará',DF:'do Distrito Federal',ES:'do Espírito Santo',GO:'de Goiás',MA:'do Maranhão',MG:'de Minas Gerais',MS:'de Mato Grosso do Sul',MT:'de Mato Grosso',PA:'do Pará',PB:'da Paraíba',PE:'de Pernambuco',PI:'do Piauí',PR:'do Paraná',RJ:'do Rio de Janeiro',RN:'do Rio Grande do Norte',RO:'de Rondônia',RR:'de Roraima',RS:'do Rio Grande do Sul',SC:'de Santa Catarina',SE:'de Sergipe',SP:'de São Paulo',TO:'do Tocantins'};
const UF = Object.fromEntries(Object.entries(NAMES).map(([uf,of],i)=>[uf,[of.replace(/^d[aeo] /,''),i,0]]));

type Listener = (event:unknown) => void;
async function portal({narrow, path = '/'}:{narrow:boolean, path?:string}) {
  const people = Object.keys(UF).map((uf,i)=>({id:String(i), uf, name:`Pessoa ${uf}`}));
  const listeners:Record<string,Listener[]> = {};
  const seen = {atlas:'', footer:'', focused:'', scrolled:''};
  const elements:Record<string,object> = {
    '#atlas':{set innerHTML(value:string){seen.atlas=value;}, matches:()=>false},
    '.footer':{set innerHTML(value:string){seen.footer=value;}},
  };
  const source = await readFile(new URL('../real/portal.js', import.meta.url), 'utf8');
  runInNewContext(source, {
    window:{
      Clareia:{
        UF, model:'editorial', state:{category:'Todas', house:'camara'}, all:()=>people, byTotal:()=>people, person:(id:string)=>people[+id],
        comparable:()=>true, cells:()=>[100], sum:(cells:number[])=>cells.reduce((a,b)=>a+b,0), money:String, compact:String, number:String,
        escape:String, icon:()=>'', avatar:()=>'', listMore:()=>'', label:String, span:()=>'Jan 2025', setPath:()=>{},
        parseRoute:()=>path.startsWith('/estado/')?{type:'estado', uf:path.slice(8)}:null,
      },
      ClareiaPages:{titles:{home:'Clareia', state:(_uf:string, name:string)=>name}, ofUf:PAGES.ofUf},
      ClareiaData:{monthNames:['Jan'], coverage:[0], loadSuppliers:()=>new Promise(()=>{})},
    },
    document:{
      title:'Clareia',
      querySelector:(selector:string)=>elements[selector] ?? (selector.startsWith('#atlas ')||selector.startsWith('[data-p')||selector==='#map-select'
        ? {focus:()=>{seen.focused=selector;}, scrollIntoView:()=>{seen.scrolled=selector;}} : null),
      addEventListener:(name:string, listener:Listener)=>{(listeners[name]??=[]).push(listener);},
    },
    location:{pathname:path}, matchMedia:(query:string)=>({matches:narrow&&query.includes('max-width'), addEventListener:()=>{}}), addEventListener:()=>{},
    ResizeObserver:class {},
  });
  const emit = (name:string, event:unknown) => { for (const listener of listeners[name] ?? []) listener(event); };
  const click = (dataset:Record<string,string>) => emit('click', {target:{closest:(selector:string)=>selector.includes('[data-p],')?{dataset, hasAttribute:()=>false}:null}, composedPath:()=>[]});
  return {seen, listeners, emit, click};
}

const title = (html:string) => /<(h\d)[^>]*class="atlas-title"[^>]*>([^<]*)</.exec(html)?.slice(1);

test('every state heading uses the right preposition', async () => {
  const {seen, click} = await portal({narrow:false});
  for (const [uf, of] of Object.entries(NAMES)) {
    click({pUf:uf});
    assert.deepEqual(title(seen.atlas), ['h3', `Deputados federais ${of}`]);
  }
});

test('the state heading is an h1 only on a direct visit to the state address', async () => {
  const {seen, click} = await portal({narrow:false, path:'/estado/SP'});
  click({pUf:'RN'});
  assert.deepEqual(title(seen.atlas), ['h1', 'Deputados federais do Rio Grande do Norte']);
});

test('a phone shows the compact row first, with the full map closed behind one button', async () => {
  const {seen, click} = await portal({narrow:true});
  click({pUf:'SP'});
  const row = seen.atlas.indexOf('class="atlas-row"'), map = seen.atlas.indexOf('id="atlas-map" hidden'), list = seen.atlas.indexOf('class="atlas-people"');
  assert.ok(row >= 0 && row < map && map < list);
  assert.match(seen.atlas, /<button[^>]*class="atlas-mini"[^>]*aria-expanded="false" aria-controls="atlas-map"/);
  assert.equal(seen.focused, '#atlas .atlas-title');
  assert.equal(seen.scrolled, '#atlas .atlas-row');
  click({p:'map-toggle'});
  assert.match(seen.atlas, /aria-expanded="true"/);
  assert.doesNotMatch(seen.atlas, /id="atlas-map" hidden/);
  assert.equal(seen.focused, '[data-p=map-toggle]');
  click({pUf:'AC'});
  assert.match(seen.atlas, /id="atlas-map" hidden/);
});

test('arrow keys on the state list keep the list open and focused', async () => {
  const {seen, emit} = await portal({narrow:true});
  const select = {id:'map-select', value:'AC', matches:()=>false, tagName:'SELECT'};
  emit('keydown', {target:select, key:'ArrowDown'});
  emit('change', {target:select});
  assert.equal(seen.focused, '#map-select');
  assert.doesNotMatch(seen.atlas, /id="atlas-map" hidden/);
  assert.equal(seen.scrolled, '');
  // The next choice without an arrow key, such as a click on the label, is a pointer choice again.
  emit('change', {target:{...select, value:'SP'}});
  assert.match(seen.atlas, /id="atlas-map" hidden/);
  assert.equal(seen.scrolled, '#atlas .atlas-row');
});

test('the desktop keeps the map beside the state, without the small map', async () => {
  const {seen, click} = await portal({narrow:false});
  click({pUf:'SP'});
  assert.ok(seen.atlas.indexOf('class="map-canvas"') < seen.atlas.indexOf('class="atlas-detail"'));
  assert.doesNotMatch(seen.atlas, /atlas-mini|atlas-row|atlas-map/);
  assert.equal(seen.scrolled, '');
});

test('the footer links to Instagram', async () => {
  const {seen, listeners} = await portal({narrow:false});
  listeners['clareia:change'].find(listener=>listener.name==='fillFooter')!({});
  assert.ok(seen.footer.includes('<a href="https://www.instagram.com/clareiaorg/" target="_blank" rel="noopener">Instagram</a>'));
});
