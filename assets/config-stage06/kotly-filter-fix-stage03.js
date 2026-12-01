/* Stage-3 fallback: uses explicit category IDs, never guesses from card text. */
(()=>{'use strict';
const find=()=>{const root=document.getElementById('manufacturers');const group=root?.querySelector('[role="group"][aria-label="Тип оборудования"]');const ul=root?.nextElementSibling?.matches('ul')?root.nextElementSibling:null;return {root,group,ul};};
document.addEventListener('click',event=>{const button=event.target.closest?.('#manufacturers button[data-category]');if(!button)return;
const category=button.dataset.category;const before=button.getAttribute('aria-pressed');
setTimeout(()=>{const {root,group,ul}=find();if(!root||!group||!ul)return;
if(button.getAttribute('aria-pressed')==='true'&&before!=='true'){document.getElementById('kotly-filter-status')?.remove();return;}
if(before==='true')return;
let visible=0;const cards=[...ul.children].filter(node=>node.tagName==='LI');
for(const card of cards){const show=category==='all'||(card.dataset.lines||'').split(' ').includes(category);card.hidden=!show;if(show)visible++;}
for(const item of group.querySelectorAll('button[data-category]')){const active=item.dataset.category===category;item.setAttribute('aria-pressed',String(active));item.classList.toggle('bg-accent',active);item.classList.toggle('text-on-accent',active);item.classList.toggle('font-semibold',active);item.classList.toggle('bg-chip',!active);item.classList.toggle('text-ink',!active);}
let note=document.getElementById('kotly-filter-status');if(!note){note=document.createElement('p');note.id='kotly-filter-status';note.setAttribute('role','status');note.className='mx-auto mt-3 max-w-6xl px-4 text-sm text-muted';ul.before(note);}
note.textContent=`Показано ${visible} карточек из загруженной части страницы. Полный перечень доступен в разделе «Производители».`;
},200);});
})();
