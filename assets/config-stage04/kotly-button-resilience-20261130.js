/* Fallbacks for primary controls on the static export. React remains authoritative
   whenever it responds; no duplicate actions are performed on successful navigation. */
(()=>{'use strict';
const txt=n=>(n?.textContent||'').trim().replace(/\s+/g,' ');
const norm=s=>(s||'').toLocaleLowerCase('ru').replace(/ё/g,'е');
const catTerms={
 'Все типы':null,'Котлы':['котлы','котел'], 'Водогрейные котлы':['водогрейные'],
 'Паровые котлы':['паровые','парогенератор'], 'Термомасляные котлы':['термомасляные','термомаслянные'],
 'Воздухонагреватели':['воздухонагреватели','теплогенератор'],
 'Котельные блоки':['котельные блоки','котельная'],
 'Горелочное оборудование':['горелки','горелочное'],
 'Автоматика и управление':['автоматика','управление']};
function home(){const bar=document.getElementById('manufacturers');let list=bar?.nextElementSibling;if(list?.id==='kotly-filter-status')list=list.nextElementSibling;return {bar,list:list?.tagName==='UL'?list:null};}
function fallbackFilter(button){const {bar,list}=home();if(!bar||!list)return false;
 const group=button.closest('[role="group"]');const label=group?.getAttribute('aria-label');
 const terms=catTerms[txt(button)];if(label==='Тип оборудования'&&!Object.prototype.hasOwnProperty.call(catTerms,txt(button)))return false;
 group?.querySelectorAll('button').forEach(b=>{const on=b===button;b.setAttribute('aria-pressed',String(on));b.classList.toggle('bg-accent',on);b.classList.toggle('text-on-accent',on);b.classList.toggle('bg-chip',!on);b.classList.toggle('text-ink',!on)});
 if(label!=='Тип оборудования')return true;
 let shown=0;[...list.children].forEach(item=>{const meta=norm(item.querySelector('p')?.textContent||'');const yes=!terms||terms.some(term=>meta.includes(term));item.hidden=!yes;if(yes)shown++});
 let status=document.getElementById('kotly-filter-status');if(!status){status=document.createElement('p');status.id='kotly-filter-status';status.setAttribute('role','status');status.style.cssText='max-width:72rem;margin:12px auto;padding:0 16px;font-size:14px;color:#536171';list.before(status)}
 status.textContent=shown?`Показано ${shown} карточек в текущей загрузке. Для полного каталога воспользуйтесь поиском.`:'В загруженной части каталога нет совпадений. Откройте полный каталог или воспользуйтесь поиском.';
 const more=list.nextElementSibling?.querySelector('button');if(more)more.hidden=!!terms;
 return true;
}
// A captured click does not cancel React; fallback only runs if the UI stayed inert.
document.addEventListener('click',e=>{
 const b=e.target.closest?.('button');if(!b)return;
 const group=b.closest('[role="group"]');
 if(group?.getAttribute('aria-label')==='Тип оборудования'&&document.getElementById('manufacturers')?.contains(group)){
  const start=group.querySelector('button[aria-pressed="true"]');const name=txt(b);
  setTimeout(()=>{if(!b.isConnected)return;const now=group.querySelector('button[aria-pressed="true"]');if(now!==b)fallbackFilter(b)},180);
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
