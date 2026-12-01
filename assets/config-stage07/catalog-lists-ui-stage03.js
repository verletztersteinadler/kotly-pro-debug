/* The same view functions are executed by the SSR exporter and by React. */
import {Jp as wrap,Kp as jsxRuntime,Wp as Link,qp as reactModule} from './index-DDgJeQTD.js';
import {
  data,pageSize,countryNames,countryText,manufacturers,modelRows,brandRows,hasSeries,
  brandSearchText,normalize,categories,categoryTitle,canonicalCategory,makerCategoryIds,
  makerTypeText,brandNav,countryIndex,countryBrands,filterRows,filterManufacturers,
  paginate,modelMetrics,
} from './catalog-list-helpers-stage03.js';

const React = wrap(reactModule());
const {jsx,jsxs} = jsxRuntime();
const h = (type,props,...children) => {
  const attributes = {...(props || {})};
  if (children.length) attributes.children = children.length === 1 ? children[0] : children;
  return (children.length > 1 ? jsxs : jsx)(type,attributes);
};
const inputClass = 'h-11 rounded-sm border border-line bg-surface px-3 text-sm';
const mainClass = 'mx-auto max-w-6xl px-4 py-8';
const titleClass = 'font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl';
const emptyClass = 'mt-6 rounded-sm border border-line bg-chip p-4 text-sm text-muted';
const gridClass = 'mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3';

function link(to, props, ...children) { return h(Link,{to,activeOptions:{exact:true},...props},...children); }
function categoryButtons(value,change) {
  return h('div',{className:'mt-3 flex gap-2 overflow-x-auto pb-1',role:'group','aria-label':'Тип оборудования'},
    [{id:'',title:'Все типы'},...categories()].map(item => {
      const active = canonicalCategory(value) === item.id;
      return h('button',{key:item.id || 'all',type:'button','data-category':item.id || 'all','aria-pressed':active,
        className:active ? 'h-10 shrink-0 rounded-sm bg-accent px-4 text-sm font-semibold text-on-accent' : 'h-10 shrink-0 rounded-sm bg-chip px-4 text-sm text-ink',
        onClick:()=>change(active ? '' : item.id)},item.title);
    }));
}
function countryOptions() {
  return [h('option',{key:'all',value:''},'Все страны'),
    ...countryIndex().map(item => h('option',{key:item.code,value:item.code},item.name)),
    h('option',{key:'unknown',value:'unknown'},'Страна бренда уточняется')];
}
function showMore(count,total,onClick) {
  if (total <= count) return null;
  return h('div',{className:'mt-6'},
    h('p',{className:'text-sm text-muted',role:'status'},'Показано ',Math.min(count,total),' из ',total,' производителей'),
    h('button',{type:'button',className:'mt-3 flex h-12 w-full items-center justify-center rounded-sm bg-accent px-6 text-base font-semibold text-on-accent hover:bg-accent-hover sm:w-auto sm:min-w-72',onClick},'Ещё'));
}
export function ManufacturerCard({item}) {
  const available = hasSeries(item.slug) || brandRows(item.slug).length > 0;
  return h('li',{'data-brand':item.slug,'data-lines':makerCategoryIds(item).join(' '),className:'flex min-h-44 flex-col overflow-hidden rounded-3xl border border-line bg-surface'},
    h('div',{className:'bg-accent px-5 py-5 text-on-accent'},
      h('p',{className:'text-xs font-semibold uppercase opacity-80'},makerTypeText(item),' · ',countryText(item)),
      h('h2',{className:'mt-2 font-display text-3xl leading-[0.95] font-extrabold tracking-[-0.04em]'},item.title)),
    h('div',{className:'flex flex-1 flex-col px-5 pt-4 pb-5'},
      item.title === item.name ? null : h('p',{className:'line-clamp-2 text-xs leading-relaxed text-muted'},item.name),
      h('p',{className:'mt-2 text-xs leading-relaxed text-muted'},available ? 'Модели, серии и опубликованные характеристики.' : 'Официальный сайт, каталог и сведения о производителе.'),
      link('/manufacturers/$slug',{params:{slug:item.slug},className:'mt-4 inline-flex min-h-11 items-center self-start rounded-sm bg-ink px-4 py-3 text-sm leading-none font-semibold text-bg hover:bg-ink/80'},available ? 'Смотреть модели и серии' : 'Страница производителя')));
}
export function HomeDirectory({search = {},onChange = ()=>{}}) {
  const filtered = filterManufacturers({...search,cat:search.line});
  const [shown,setShown] = React.useState(pageSize);
  React.useEffect(()=>setShown(pageSize),[search.q,search.line,search.country,search.region]);
  const update = patch => onChange({...patch,page:undefined});
  return h(React.Fragment,null,
    h('div',{id:'manufacturers','data-kotly-directory':'stage03',className:'mx-auto mt-8 flex max-w-6xl flex-col gap-3 px-4'},
      h('input',{value:search.q || '',onChange:event=>update({q:event.target.value}),placeholder:'Найти производителя, серию или модель','aria-label':'Поиск по производителю',className:'h-12 w-full rounded-sm border border-line bg-surface px-5 text-sm'}),
      categoryButtons(search.line,id=>update({line:id || undefined})),
      h('div',{className:'flex flex-wrap items-center gap-2'},
        h('label',{htmlFor:'factory-country',className:'text-sm text-muted'},'Страна бренда / производителя'),
        h('select',{id:'factory-country',value:search.country || '',onChange:event=>update({country:event.target.value || undefined}),className:inputClass},countryOptions())),
      h('p',{className:'text-sm text-muted',role:'status'},'Найдено производителей: ',filtered.length,'. Россия — сначала, затем остальные страны; внутри групп — по алфавиту.')),
    filtered.length ? h('ul',{className:'mx-auto mt-4 grid max-w-6xl gap-3 px-4 sm:grid-cols-2 lg:grid-cols-3'},filtered.slice(0,shown).map(item=>h(ManufacturerCard,{key:item.slug,item})))
      : h('p',{className:'mx-auto mt-6 max-w-6xl border border-line bg-surface px-4 py-8 text-center text-sm text-muted'},'По выбранным условиям производители не найдены. Измените запрос или сбросьте фильтры.'),
    h('div',{className:'mx-auto max-w-6xl px-4'},showMore(shown,filtered.length,()=>setShown(value=>value+pageSize))));
}
export function ModelCard({row}) {
  const series = row.recordType === 'series' || row.sizeId === null;
  return link('/modeli/$id',{params:{id:row.id},className:'rounded-sm border border-line bg-surface p-4 transition hover:border-accent','data-record-type':series ? 'series' : 'model'},
    h('div',{className:'text-xs font-semibold uppercase tracking-wide text-muted'},row.categoryId==='gas-generator'?row.gpRecordLevel:row.categoryId==='heat-exchanger'?row.hxRecordLevel:series ? 'Серия' : 'Модель',' · ',row.brand),
    h('h2',{className:'mt-1 text-lg font-bold'},row.model),
    h('p',{className:'text-sm text-muted'},categoryTitle(canonicalCategory(row.category))),
    row.series !== row.model ? h('p',{className:'text-sm text-muted'},row.series) : null,
    h('p',{className:'mt-1 text-xs text-muted'},'Страна бренда: ',countryText(row.slug)),
    h('div',{className:'mt-2 flex flex-wrap gap-2 text-xs'},modelMetrics(row).map((metric,index)=>h('span',{key:index,className:'rounded-sm bg-chip px-2 py-1'},metric))));
}
function pagination(result,search,maker) {
  if (result.pages <= 1) return null;
  return h('nav',{className:'mt-6 flex flex-wrap gap-2','aria-label':maker ? 'Страницы моделей и серий производителя' : 'Страницы каталога'},
    Array.from({length:result.pages},(_,index)=>index+1).map(page=>link(maker ? '/modeli/marki/$brand' : '/modeli/',{
      key:page,params:maker ? {brand:maker.slug} : undefined,
      search:maker ? {page:page===1 ? undefined : String(page)} : {...search,page:page===1 ? undefined : String(page)},
      'aria-current':page===result.page ? 'page' : undefined,
      className:page===result.page ? 'rounded-sm bg-accent px-3 py-2 text-sm font-semibold text-on-accent' : 'rounded-sm bg-chip px-3 py-2 text-sm text-ink'},page)));
}
export function ModelCatalog({search = {},onChange = ()=>{}}) {
  const rows = filterRows(search);
  const makers = filterManufacturers(search,rows);
  const pages = paginate(rows,search.page);
  const isHx=search.cat==='heat-exchanger';
  const isGp=search.cat==='gas-generator';
  const isDg=search.cat==='diesel-generator';
  const showModels = Boolean(String(search.q || '').trim() || search.brand || isHx || isGp || isDg);
  const [shown,setShown] = React.useState(pageSize);
  React.useEffect(()=>setShown(pageSize),[search.q,search.cat,search.country,search.brand,search.minPower,search.maxPower,search.hxType,search.gpFuel,search.dgVoltage]);
  const update = patch => onChange({...patch,page:undefined});
  return h('main',{id:'kp6-main',tabIndex:-1,className:mainClass},
    h('h1',{className:titleClass},'Модели и серии оборудования'),
    h('p',{className:'mt-2 max-w-2xl text-sm text-muted'},'Выберите производителя и тип оборудования или найдите модель по названию. Диапазон мощности серии отображается отдельно от мощности конкретной модели.'),
    h('div',{className:'mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3'},
      h('input',{value:search.q || '',onChange:event=>update({q:event.target.value}),placeholder:'Модель, бренд, серия или код','aria-label':'Поиск модели или серии',className:inputClass}),
      h('select',{value:search.brand || '',onChange:event=>update({brand:event.target.value}), 'aria-label':'Производитель',className:inputClass},
        h('option',{value:''},'Все производители'),brandNav().map(item=>h('option',{key:item.slug,value:item.slug},item.title))),
      h('select',{value:search.country || '',onChange:event=>update({country:event.target.value}),'aria-label':'Страна бренда / производителя',className:inputClass},countryOptions()),
      isHx? h('select',{value:search.hxType||'',onChange:event=>update({hxType:event.target.value}),'aria-label':'Конструкция теплообменника',className:inputClass},h('option',{value:''},'Все конструкции'),[...new Set(modelRows().filter(r=>r.categoryId==='heat-exchanger').map(r=>r.hxType).filter(Boolean))].sort().map(v=>h('option',{key:v,value:v},v))):h('input',{value:search.minPower || '',onChange:event=>update({minPower:event.target.value.replace(/[^0-9.,]/g,'')}),placeholder:isDg?'Осн. / ном. мощность от, кВт':isGp?'Эл. мощность от, кВт':'Мощность от, кВт','aria-label':isGp?'Минимальная электрическая мощность, кВт':'Минимальная мощность, кВт',inputMode:'decimal',className:inputClass}),
      isHx?h('p',{className:'text-xs text-muted'},'Тепловой расчёт по обоим контурам обязателен. Модели одной конструкции не являются автоматически аналогами.'):h('input',{value:search.maxPower || '',onChange:event=>update({maxPower:event.target.value.replace(/[^0-9.,]/g,'')}),placeholder:isDg?'Осн. / ном. мощность до, кВт':isGp?'Эл. мощность до, кВт':'Мощность до, кВт','aria-label':isGp?'Максимальная электрическая мощность, кВт':'Максимальная мощность, кВт',inputMode:'decimal',className:inputClass}),
      isGp?h('select',{value:search.gpFuel||'',onChange:event=>update({gpFuel:event.target.value}),'aria-label':'Вид газа / топлива',className:inputClass},h('option',{value:''},'Все виды газа'),[...new Set(modelRows().filter(r=>r.categoryId==='gas-generator').map(r=>r.gpFuel).filter(Boolean))].sort().map(v=>h('option',{key:v,value:v},v))):null,isDg?h('select',{value:search.dgVoltage||'',onChange:event=>update({dgVoltage:event.target.value}),'aria-label':'Напряжение по каталогу',className:inputClass},h('option',{value:''},'Все напряжения'),[...new Set(modelRows().filter(r=>r.categoryId==='diesel-generator').map(r=>r.dgVoltage).filter(Boolean))].sort().map(v=>h('option',{key:v,value:v},v))):null,h('button',{type:'button',className:'h-11 rounded-sm bg-chip px-3 text-sm text-ink',onClick:()=>onChange({q:undefined,brand:undefined,cat:undefined,country:undefined,minPower:undefined,maxPower:undefined,hxType:undefined,gpFuel:undefined,dgVoltage:undefined,page:undefined})},'Сбросить фильтры')),
    categoryButtons(search.cat,id=>update({cat:id,hxType:undefined,gpFuel:undefined,dgVoltage:undefined,...(id==='heat-exchanger'?{minPower:undefined,maxPower:undefined}:{})})),
    isDg?h('p',{className:'mt-3 text-xs text-muted'},'Фильтр по мощности использует только основную / номинальную мощность из каталога, не резервную и не максимальную. Исполнения с неуточнённым режимом и только ESP исключаются при задании диапазона. Режим работы подтвердить по паспорту.'):null,isGp?h('p',{className:'mt-3 text-xs text-muted'},'Фильтр по электрической мощности не включает исполнения, у которых подтверждена только верхняя граница. Тепловая мощность и вид газа проверяются отдельно.'):null,h('p',{className:'mt-4 text-sm text-muted',role:'status'},'Найдено карточек: ',rows.length,' · производителей: ',makers.length,
      showModels ? ` · показано ${pages.rows.length} из ${rows.length}` : ''),
    showModels && makers.length ? h('div',{className:'mt-3 flex flex-wrap gap-2 text-sm'},makers.slice(0,12).map(maker=>link('/manufacturers/$slug',{key:maker.slug,params:{slug:maker.slug},className:'rounded-sm bg-chip px-3 py-2 text-accent'},maker.title))) : null,
    showModels ? h('div',{className:gridClass},pages.rows.map(row=>h(ModelCard,{key:row.url,row})))
      : h('ul',{className:gridClass},makers.slice(0,shown).map(item=>h(ManufacturerCard,{key:item.slug,item}))),
    !showModels ? showMore(shown,makers.length,()=>setShown(value=>value+pageSize)) : null,
    showModels && rows.length === 0 ? h('p',{className:emptyClass},makers.length ? 'Модели и серии по этому запросу пока не опубликованы. Откройте страницу производителя, чтобы посмотреть официальный каталог.' : 'По выбранным условиям карточки не найдены. Измените запрос или сбросьте фильтры.') : null,
    !showModels && makers.length === 0 ? h('p',{className:emptyClass},'По выбранным условиям производители не найдены. Измените запрос или сбросьте фильтры.') : null,
    showModels ? pagination(pages,search) : null);
}
export function BrandModelList({maker,search = {}}) {
  const rows = brandRows(maker.slug);
  const pages = paginate(rows,search.page);
  return h('main',{id:'kp6-main',tabIndex:-1,className:mainClass},
    h('nav',{className:'text-sm text-muted','aria-label':'Хлебные крошки'},
      link('/',{className:'hover:text-ink'},'Главная'),h('span',null,' / '),
      link('/modeli/',{search:{},className:'hover:text-ink'},'Модели и серии'),h('span',null,' / '),h('span',{className:'text-ink'},maker.title)),
    h('h1',{className:'mt-4 '+titleClass},'Модели и серии ',maker.title),
    h('p',{className:'mt-2 text-sm text-muted'},rows.length,' карточек · ',link('/manufacturers/$slug',{params:{slug:maker.slug},className:'text-accent hover:underline'},'страница производителя')),
    h('div',{className:'mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3'},pages.rows.map(row=>h(ModelCard,{key:row.url,row}))),
    rows.length === 0 ? h('p',{className:emptyClass},'Модели и серии пока не опубликованы. Официальный каталог доступен на странице производителя.') : null,
    pagination(pages,search,maker));
}
export function ManufacturersDirectory() {
  const [query,setQuery] = React.useState('');
  const rows = manufacturers().filter(maker=>!normalize(query) || normalize(brandSearchText(maker)).includes(normalize(query)));
  return h('main',{id:'kp6-main',tabIndex:-1,className:mainClass},
    h('h1',{className:titleClass},'Производители оборудования'),
    h('p',{className:'mt-2 text-sm text-muted'},'Все производители и самостоятельные бренды каталога. Сначала Россия, затем остальные страны; внутри групп — по алфавиту.'),
    h('nav',{id:'kotly-catalog-directory-nav','aria-label':'Разделы портала',className:'mt-4 flex flex-wrap gap-3 text-sm'},
      link('/modeli/',{className:'font-semibold text-accent underline'},'Модели и серии оборудования'),
      link('/strany/',{className:'font-semibold text-accent underline'},'По странам брендов'),
      link('/o-proekte/',{className:'font-semibold text-accent underline'},'О проекте')),
    h('input',{value:query,onChange:event=>setQuery(event.target.value),placeholder:'Название производителя или бренда','aria-label':'Поиск по производителю',className:'mt-4 h-11 w-full max-w-md rounded-sm border border-line bg-surface px-4 text-sm'}),
    h('p',{className:'mt-3 text-sm text-muted',role:'status'},'Найдено производителей: ',rows.length),
    h('ul',{className:'mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3'},rows.map(maker=>h('li',{key:maker.slug},
      link('/manufacturers/$slug',{params:{slug:maker.slug},className:'block rounded-sm border border-line bg-surface px-4 py-3 text-sm font-semibold transition hover:border-accent'},
        maker.title,h('span',{className:'mt-0.5 block text-xs font-normal text-muted'},countryText(maker)))))));
}
export function CountryDirectory() {
  return h('main',{id:'kp6-main',tabIndex:-1,className:mainClass},
    h('h1',{className:titleClass},'Производители и бренды по странам'),
    h('p',{className:'mt-2 max-w-2xl text-sm text-muted'},'Здесь указана страна бренда или производителя. Страна производства конкретного оборудования может отличаться; её проверяют по документации модели.'),
    h('ul',{className:'mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3'},
      countryIndex().map(item=>h('li',{key:item.code},link('/strany/$cc',{params:{cc:item.code},className:'flex items-center justify-between rounded-sm border border-line bg-surface px-4 py-3 text-sm transition hover:border-accent'},
        h('span',{className:'font-semibold'},item.name),h('span',{className:'text-muted'},item.count)))),
      h('li',null,link('/modeli/',{search:{country:'unknown'},className:'flex items-center justify-between rounded-sm border border-line bg-surface px-4 py-3 text-sm transition hover:border-accent'},
        h('span',{className:'font-semibold'},'Страна бренда уточняется'),h('span',{className:'text-muted'},'→')))));
}
export function CountryBrands({cc}) {
  const rows = countryBrands(cc);
  const title = countryNames[cc] || cc.toUpperCase();
  return h('main',{id:'kp6-main',tabIndex:-1,className:mainClass},
    h('nav',{className:'text-sm text-muted','aria-label':'Хлебные крошки'},
      link('/',{className:'hover:text-ink'},'Главная'),h('span',null,' / '),
      link('/strany/',{className:'hover:text-ink'},'Страны брендов'),h('span',null,' / '),h('span',{className:'text-ink'},title)),
    h('h1',{className:'mt-4 '+titleClass},'Производители и бренды: ',title),
    h('p',{className:'mt-2 text-sm text-muted'},'Производителей: ',rows.length,'. ',link('/modeli/',{search:{country:cc},className:'text-accent hover:underline'},'Модели и серии этих производителей')),
    h('p',{className:'mt-2 text-sm text-muted'},'Страна бренда не означает, что все его модели изготовлены в этой стране.'),
    h('ul',{className:'mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3'},rows.map(maker=>h('li',{key:maker.slug},
      link('/manufacturers/$slug',{params:{slug:maker.slug},className:'block rounded-sm border border-line bg-surface px-4 py-3 text-sm font-semibold transition hover:border-accent'},maker.title)))),
    rows.length === 0 ? h('p',{className:emptyClass},'В текущем каталоге нет производителей с подтверждённой привязкой к этой стране.') : null);
}
