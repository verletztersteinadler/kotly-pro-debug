/* Backup controller for the manufacturer category strip when hydration is unavailable.
   React remains authoritative when its own filter handlers work. */
(()=>{'use strict';
const idMap={'Все типы':'all','Котлы':'boiler','Водогрейные котлы':'water','Паровые котлы':'steam','Термомасляные котлы':'oil','Воздухонагреватели':'air','Котельные блоки':'block','Горелочное оборудование':'burner','Автоматика и управление':'auto'};
const tags={boiler:['котлы','водогрейные','паровые','термомасляные'],water:['водогрейные'],steam:['паровые','парогенератор'],oil:['термомасляные','термомаслянные','термомасляный'],air:['воздухонагреватели','теплогенератор'],block:['котельные блоки','котельная'],burner:['горелки','горелочное'],auto:['автоматика','управление']};
const normalize=s=>(s||'').toLocaleLowerCase('ru').replace(/ё/g,'е');
const find=()=>{const root=document.getElementById('manufacturers');const group=root?.querySelector('[role="group"][aria-label="Тип оборудования"]');const ul=root?.nextElementSibling?.matches('ul')?root.nextElementSibling:null;return {root,group,ul};};
function applyFallback(type){const {root,group,ul}=find();if(!root||!group||!ul)return;
 group.querySelectorAll('button').forEach(btn=>{const active=idMap[btn.textContent.trim()]===type;btn.setAttribute('aria-pressed',String(active));btn.classList.toggle('bg-accent',active);btn.classList.toggle('text-on-accent',active);btn.classList.toggle('font-semibold',active);btn.classList.toggle('bg-chip',!active);btn.classList.toggle('text-ink',!active);});
 const cards=[...ul.children].filter(el=>el.tagName==='LI');let visible=0;
 cards.forEach(el=>{const title=normalize(el.querySelector('p')?.textContent||'');const show=type==='all'||(tags[type]||[]).some(t=>title.includes(t));el.hidden=!show;if(show)visible++;});
 let note=document.getElementById('kotly-filter-status');if(!note){note=document.createElement('p');note.id='kotly-filter-status';note.setAttribute('role','status');note.style.cssText='max-width:72rem;margin:12px auto 0;padding:0 16px;font-size:14px;color:#536171';ul.before(note)}
 note.textContent=visible?`Показано ${visible} карточек из загруженной страницы. Для полного ассортимента используйте поиск.`:'В текущей загруженной части каталога нет таких карточек. Попробуйте поиск по модели или производителю.';
 const more=ul.nextElementSibling?.querySelector('button');if(more)more.hidden=type!=='all';
}
document.addEventListener('click',e=>{const b=e.target.closest?.('#manufacturers [role="group"][aria-label="Тип оборудования"] button');if(!b)return;const type=idMap[b.textContent.trim()];if(!type)return;
 const {group}=find();const before=group?.querySelector('button[aria-pressed="true"]')?.textContent.trim();
 setTimeout(()=>{const {group}=find();if(!group)return;const after=group.querySelector('button[aria-pressed="true"]')?.textContent.trim();
 if(after!==b.textContent.trim()||after===before&&before!==b.textContent.trim()){applyFallback(type)}else{document.getElementById('kotly-filter-status')?.remove()}
 },150);
});
})();
