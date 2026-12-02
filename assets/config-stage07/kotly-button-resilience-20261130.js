/* Fallbacks for primary controls on the static export. React remains authoritative
   whenever it responds; no duplicate actions are performed on successful navigation. */
(()=>{'use strict';
const txt=n=>(n?.textContent||'').trim().replace(/\s+/g,' ');
// A captured click does not cancel React; fallback only runs if the UI stayed inert.
document.addEventListener('click',e=>{
 const b=e.target.closest?.('button');if(!b)return;
 const group=b.closest('[role="group"]');
 if(group?.getAttribute('aria-label')==='Тип оборудования'&&document.getElementById('manufacturers')?.contains(group)){
  const cat=b.getAttribute('data-category')||'';
  setTimeout(()=>{if(!b.isConnected)return;const now=group.querySelector('button[aria-pressed="true"]');
if(now===b){document.querySelectorAll('#manufacturers li[hidden]').forEach(li=>{li.hidden=false});const more=document.getElementById('manufacturers')?.nextElementSibling?.querySelector('button');if(more)more.hidden=false;document.getElementById('kotly-filter-status')?.remove();return;}
const url=new URL(location.href);if(cat&&cat!=='all')url.searchParams.set('line',cat);else url.searchParams.delete('line');if(url.href!==location.href)location.assign(url.href)},180);
 }
 if(group?.getAttribute('aria-label')==='Режим поиска'){
  const prev=group.querySelector('button[aria-pressed="true"]');
  setTimeout(()=>{if(!b.isConnected)return;if(group.querySelector('button[aria-pressed="true"]')===prev&&b!==prev){group.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));const input=group.closest('form')?.querySelector('input[type="search"]');if(input)input.placeholder=txt(b)==='Модель'?'Найти модель':'Найти производителя'}},180);
 }
 if(txt(b)==='Ещё'&&b.closest('div')?.querySelector('p[role="status"]')){
  const old=txt(b.closest('div').querySelector('p[role="status"]'));
  setTimeout(()=>{if(b.isConnected&&txt(b.closest('div')?.querySelector('p[role="status"]'))===old){b.outerHTML='<a class="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-6 font-semibold text-on-accent" href="/manufacturers-catalog/">Открыть весь каталог →</a>'}},220);
 }
 if(b.getAttribute('aria-label')==='Открыть меню'){
  const prev=b.getAttribute('aria-expanded');setTimeout(()=>{if(!b.isConnected||b.getAttribute('aria-expanded')!==prev||prev==='true')return;
   let nav=document.getElementById('kotly-fallback-menu');if(!nav){nav=document.createElement('nav');nav.id='kotly-fallback-menu';nav.setAttribute('aria-label','Мобильная навигация');nav.style.cssText='padding:12px 16px;display:flex;gap:10px;flex-wrap:wrap;background:#0c1520';
    [['Готовое решение','/kotelnaya/'],['Инженерный калькулятор','/kalkulyatory/'],['Каталог','/manufacturers-catalog/']].forEach(([t,href])=>{const a=document.createElement('a');a.textContent=t;a.href=href;a.style.cssText='color:white;padding:12px 8px';nav.appendChild(a)});b.closest('header')?.appendChild(nav)}
   else nav.remove();b.setAttribute('aria-expanded',String(!!document.getElementById('kotly-fallback-menu')));
  },180);
 }
 // SSR modal triggers need at least a meaningful route when hydration fails.
 if(txt(b)==='Весь открытый каталог Подобрать оборудование'){
  const old=location.href;setTimeout(()=>{if(location.href===old&&!document.querySelector('[role="dialog"]'))location.assign('/manufacturers-catalog/')},250);
 }
},true);
// Forms must have useful behavior even if the JS application fails to hydrate.
document.addEventListener('submit',e=>{const form=e.target;if(!form.matches('form[role="search"]'))return;
 const input=form.querySelector('input[name="catalog-search"]');if(!input)return;
 const query=input.value.trim();if(!query)return;
 const mode=form.querySelector('[role="group"][aria-label="Режим поиска"] button[aria-pressed="true"]');
 const target=(txt(mode)==='Модель'?'/modeli/':'/')+'?q='+encodeURIComponent(query);
 const at=location.href;setTimeout(()=>{if(location.href===at)location.assign(target)},220);
},true);
})();
