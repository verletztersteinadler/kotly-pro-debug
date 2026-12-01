/* KOTLY.PRO stage 6. Shared SSR/client metadata records, no DOM mutation races.
 * Route heads remain owned by TanStack/React. Initial head is cached before
 * hydration; later navigation loads one cached, versioned static JSON shard.
 */
import config from './kotly-seo-config-stage07-20261201.js';

const SITE = 'https://kotly.pro';
const brands = new Set(config.brandSlugs);
const pageLimits = config.brandPages;
const records = new Map();
const requests = new Map();
const names = new Set(['description','robots','twitter:card','twitter:title','twitter:description','twitter:image']);
const properties = new Set(['og:title','og:description','og:url','og:type','og:image','og:site_name','og:locale']);
const functional = new Set(['q','region','line','country','type','fuel','power','steam','sort','series','ask','accepted','cat','brand','maxPower','minPower','hxType','gpFuel','dgVoltage']);
const fixedRoutes = new Set(['/','/contact/','/kalkulyatory/','/kotelnaya/','/manufacturers-catalog/','/o-proekte/','/politika/','/soglasie/','/modeli/','/strany/']);

function managed(meta) {
  return !!meta && ('title' in meta || names.has(meta.name) || properties.has(meta.property));
}
function metaValue(selector) {
  return document.head.querySelector(selector)?.getAttribute('content') || '';
}
function normalizePath(value) {
  let path = value || '/';
  if (path.endsWith('/index.html')) path = path.slice(0,-10);
  if (path !== '/' && !path.endsWith('/') && !/\.[a-z0-9]+$/i.test(path)) path += '/';
  const alias = /^\/manufacturers\/([^/]+)\/$/.exec(path);
  if (alias && brands.has(alias[1])) path = '/' + alias[1] + '/';
  return path;
}
function parsePage(value) {
  if (typeof value !== 'string') return null;
  let decoded = value;
  try { const parsed = JSON.parse(value); if (typeof parsed === 'string' || typeof parsed === 'number') decoded = String(parsed); } catch {}
  return /^\d+$/.test(decoded) && Number.isSafeInteger(Number(decoded)) ? Number(decoded) : null;
}
function validPage(brand, page) {
  return !!page && page > 1 && page <= (pageLimits[brand] || 1);
}
function pathnameFor(context) {
  let path = normalizePath(context.match?.pathname || '/');
  const match = /^\/modeli\/marki\/([^/]+)\/$/.exec(path);
  if (match) {
    const raw = context.match?.search?.page;
    const page = parsePage(typeof raw === 'number' ? String(raw) : raw);
    if (validPage(match[1],page)) path += 'page/' + page + '/';
  }
  return path;
}
function functionalQuery(context, path) {
  const search = context.match?.search || {};
  for (const key of functional) {
    if (search[key] !== undefined && search[key] !== null && String(search[key]) !== '') return true;
  }
  if (search.page !== undefined && !/^\/modeli\/marki\/[^/]+\/page\/\d+\/$/.test(path)) return true;
  return false;
}
function shardId(path) {
  let h = 2166136261;
  for (let i=0; i<path.length; i++) h = Math.imul(h ^ path.charCodeAt(i),16777619) >>> 0;
  return (h % config.shards).toString(16).padStart(2,'0');
}
function cacheInitialHead() {
  if (typeof document === 'undefined') return;
  const canonical = document.head.querySelector('link[rel="canonical"]')?.getAttribute('href');
  if (!canonical?.startsWith(SITE+'/')) return;
  let schema = null;
  try { schema = JSON.parse(document.getElementById(config.schemaId)?.textContent || 'null'); } catch {}
  const path = new URL(canonical).pathname;
  records.set(path, {path, canonical, title:document.title,
    description:metaValue('meta[name="description"]'),
    robots:metaValue('meta[name="robots"]') || 'index,follow,max-image-preview:large',
    ogType:metaValue('meta[property="og:type"]') || 'website', schema});
}
cacheInitialHead();

async function loadRecord(path) {
  if (records.has(path)) return records.get(path);
  const shard = shardId(path);
  if (!requests.has(shard)) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),4000);
    const promise = fetch('/assets/seo-'+config.version+'/'+shard+'.json', {credentials:'same-origin',signal:controller.signal})
      .then(response => { if (!response.ok) throw new Error('SEO shard HTTP '+response.status); return response.json(); })
      .then(bucket => { for (const [key, record] of Object.entries(bucket)) records.set(key,record); })
      .catch(error => { requests.delete(shard); throw error; })
      .finally(()=>clearTimeout(timer));
    requests.set(shard,promise);
  }
  await requests.get(shard);
  return records.get(path);
}
function fallbackRecord(base,path) {
  let title='', description='';
  for (const meta of base.meta || []) {
    if (meta?.title) title=meta.title;
    if (meta?.name==='description') description=meta.content || '';
  }
  return {path,canonical:SITE+path,title:title || 'Котлы.pro — каталог оборудования',description,
    robots:'index,follow,max-image-preview:large',ogType:'website',schema:null};
}
function headFor(base,record,noindex) {
  const title=record.title, description=record.description, canonical=record.canonical;
  const meta=(base.meta || []).filter(item=>!managed(item));
  meta.push({title}, {name:'description',content:description},
    {name:'robots',content:noindex?'noindex,follow':record.robots},
    {property:'og:title',content:title}, {property:'og:description',content:description},
    {property:'og:url',content:canonical}, {property:'og:type',content:record.ogType},
    {property:'og:image',content:SITE+'/og.jpg'}, {property:'og:site_name',content:'Котлы.pro'},
    {property:'og:locale',content:'ru_RU'}, {name:'twitter:card',content:'summary_large_image'},
    {name:'twitter:title',content:title}, {name:'twitter:description',content:description},
    {name:'twitter:image',content:SITE+'/og.jpg'});
  const scripts=(base.scripts || []).filter(item=>item?.id!==config.schemaId);
  if (record.schema) scripts.push({id:config.schemaId,type:'application/ld+json',
    children:JSON.stringify(record.schema).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')});
  return {...base,meta,links:[...(base.links || []).filter(item=>item?.rel!=='canonical'),{rel:'canonical',href:canonical}],scripts};
}

export function installSeo(rootRoute, routeChildren) {
  const originalRoot = rootRoute.options.head;
  rootRoute.options.head = async context => {
    const base = await originalRoot?.(context) || {};
    return {...base,meta:(base.meta || []).filter(item=>!managed(item))};
  };
  for (const route of Object.values(routeChildren)) {
    const original = route.options.head;
    // Redirect-only routes keep their own lifecycle and receive no new head.
    if (typeof original !== 'function') continue;
    route.options.head = async context => {
      const base = await original(context) || {};
      const path = pathnameFor(context);
      let record;
      try { record=await loadRecord(path); }
      catch (error) { console.warn('Котлы.pro: метаданные недоступны, используется резервный заголовок.',error); }
      return headFor(base, record || fallbackRecord(base,path), functionalQuery(context,path));
    };
  }
}

/* Existing SSR matches and route IDs remain /manufacturers/$slug and
 * /modeli/marki/$brand. Rewrite only their public address; unknown slugs and
 * invalid pages are not mapped into these existing routes.
 */
export function withBrandAliases(previous) {
  return {
    input({url}) {
      let result=previous?.input?.({url}) || url;
      const path=normalizePath(result.pathname);
      const single=/^\/([^/]+)\/$/.exec(path);
      if (single && brands.has(single[1])) result.pathname='/manufacturers/'+single[1]+'/';
      const paged=/^\/modeli\/marki\/([^/]+)\/page\/(\d+)\/$/.exec(path);
      if (paged && validPage(paged[1],Number(paged[2]))) {
        result.pathname='/modeli/marki/'+paged[1]+'/';
        result.searchParams.set('page',JSON.stringify(paged[2]));
      }
      return result;
    },
    output({url}) {
      let path=normalizePath(url.pathname);
      const byBrand=/^\/modeli\/marki\/([^/]+)\/$/.exec(path);
      if (byBrand && brands.has(byBrand[1])) {
        const page=parsePage(url.searchParams.get('page'));
        if (validPage(byBrand[1],page)) { path+='page/'+page+'/'; url.searchParams.delete('page'); }
        else if (page===1) url.searchParams.delete('page');
      }
      const root=/^\/([^/]+)\/$/.exec(path);
      const known=fixedRoutes.has(path) || (root&&brands.has(root[1])) || /^\/modeli\/(?:[a-f0-9]{10}|(?:hx|gp|dg)-[a-z0-9-]+)\/$/.test(path) || /^\/strany\/[a-z]{2}\/$/.test(path) || (byBrand&&brands.has(byBrand[1])) || /^\/modeli\/marki\/[^/]+\/page\/\d+\/$/.test(path);
      if (known) url.pathname=path;
      return previous?.output?.({url}) || url;
    }
  };
}
