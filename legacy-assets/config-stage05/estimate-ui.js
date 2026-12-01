(()=>{'use strict';
const typeLabels={H:'Водогрейная',MV:'Термомасляная',P:'Паровая'};
const units={H:'кВт',MV:'кВт',P:'кВт (номинал по прайсу)'};
const rub=n=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:0}).format(n);
let priceData=null;
const categories=[['all','Все'],['boiler','Котлы'],['pump','Насосы'],['burner','Горелки'],['air','Воздухонагреватели'],['expansion','Расширительные баки'],['exchanger','Теплообменники'],['gensetgas','ГПЭС'],['gensetdiesel','ДГУ'],['plant','Котельные установки'],['steam','Парогенераторы']];
function keyFor(text){const t=String(text||'').toLowerCase();if(/насос|pump|циркуляц/.test(t))return'pump';if(/горел|burner/.test(t))return'burner';if(/воздухо|теплогенератор|air heater/.test(t))return'air';if(/расширитель|expansion/.test(t))return'expansion';if(/теплообмен|heat exchang/.test(t))return'exchanger';if(/газопоршн|гпэс|gas engine/.test(t))return'gensetgas';if(/дизельн.*генератор|\bдгу\b|diesel gen/.test(t))return'gensetdiesel';if(/котельн.*установ|блочно.модул|котельная/.test(t))return'plant';if(/парогенератор|steam generator/.test(t))return'steam';if(/кот|boiler|паров|водогре|термомаслян/.test(t))return'boiler';return''}
// The Cyrillic logo is already rendered by React and static HTML.
// Its children must remain owned by React during hydration and updates.
/* KOTLY_STAGE04_SHARED_PRICE */
let stage4PriceLoading=false;
function initEstimate(){
 if(!/^\/kalkulyatory\/?$/.test(location.pathname)||document.getElementById('kotly-estimate')||stage4PriceLoading)return;
 stage4PriceLoading=true;
 import('/assets/configuration-stage05/standalone.js').then(m=>m.initStandalonePrice()).finally(()=>{stage4PriceLoading=false;});
}
let registry=null,modelData=null,selected='all',shown=30;
function makeCard(obj){const li=document.createElement('li');li.className='kotly-card-custom';const tag=document.createElement('span');tag.className='kotly-card-kind';tag.textContent=obj.type||obj.category||'Оборудование';const h=document.createElement('h3');h.textContent=obj.title||[obj.brand,obj.model].filter(Boolean).join(' — ');const a=document.createElement('a');a.href=obj.url;a.className='kotly-card-action';a.textContent='Характеристики и запрос КП';li.append(tag,h,a);return li;}
function categoryMatches(){const ms=(registry||[]).filter(m=>keyFor(m.type||'')===selected);const seen=new Set(ms.map(x=>x.url));const models=(modelData||[]).filter(m=>keyFor(m.category||'')===selected&&!seen.has(m.url)).map(m=>({title:[m.brand||m.manufacturer,m.model].filter(Boolean).join(' — '),url:m.url,type:m.category}));return [...ms,...models];}
function initFilters(){if(location.pathname!=='/')return;const box=document.getElementById('manufacturers');if(!box)return;
const original=box.querySelector('[aria-label="Направление"]');if(!original)return;original.style.display='none';let bar=document.getElementById('kotly-category-filters');if(!bar){bar=document.createElement('div');bar.id='kotly-category-filters';bar.className='kotly-categories';bar.setAttribute('role','group');bar.setAttribute('aria-label','Фильтр по видам оборудования');original.insertAdjacentElement('afterend',bar);for(const [key,label]of categories){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.cat=key;b.setAttribute('aria-pressed',String(key===selected));b.addEventListener('click',()=>{selected=key;shown=30;renderCategory();});bar.append(b)}}
const native=box.nextElementSibling&&box.nextElementSibling.matches('ul')?box.nextElementSibling:null;if(!native)return;
let custom=document.getElementById('kotly-filter-results');if(!custom){custom=document.createElement('ul');custom.id='kotly-filter-results';custom.className=native.className;native.insertAdjacentElement('afterend',custom);}
let more=document.getElementById('kotly-filter-more');if(!more){more=document.createElement('button');more.id='kotly-filter-more';more.className='kotly-more';more.type='button';more.textContent='Показать ещё 30';more.addEventListener('click',()=>{shown+=30;renderCategory()});custom.insertAdjacentElement('afterend',more)}
function renderCategory(){const btns=bar.querySelectorAll('button[data-cat]');btns.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cat===selected)));
if(selected==='all'){native.style.display='';custom.hidden=true;more.hidden=true;return;}native.style.display='none';custom.hidden=false;const matches=categoryMatches();custom.replaceChildren(...matches.slice(0,shown).map(makeCard));if(!matches.length){const item=document.createElement('li');item.className='kotly-category-empty';item.textContent='Подтверждённых карточек этой категории пока нет. Подбор под задачу — по запросу инженеру.';const link=document.createElement('a');link.href='/#contact';link.textContent=' Отправить запрос';item.append(link);custom.append(item)}more.hidden=shown>=matches.length;}
renderCategory();}
function run(){initFilters();initEstimate()}
document.addEventListener('kotly:constructor-ready',run);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
Promise.all([fetch('/category-index.json').then(x=>x.json()),fetch('/modeli/catalog-data.json').then(x=>x.json())]).then(([a,b])=>{registry=a;modelData=b;initFilters();const selectedBtn=document.querySelector('#kotly-category-filters button[aria-pressed="true"]');if(selectedBtn&&selectedBtn.dataset.cat!=='all')selectedBtn.click()}).catch(()=>{});
let n=0;const interval=setInterval(()=>{run();if(++n>=14)clearInterval(interval)},750);
})();
