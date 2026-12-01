import {dgMetrics} from '/assets/diesel-generator-stage12.js';
import {gpMetrics} from '/assets/gas-generator-stage11.js';
import {hxMetrics} from '/assets/heat-exchanger-stage10.js';
/* Shared, deterministic catalogue listing rules. No inferred engineering values. */
import data from '/assets/catalogue-data-stage07.js';

export {data};
export const pageSize = 30;
const transliteration = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};
export const countryNames = {at:'Австрия',by:'Беларусь',ba:'Босния и Герцеговина',gb:'Великобритания',hu:'Венгрия',de:'Германия',dk:'Дания',ie:'Ирландия',es:'Испания',it:'Италия',kz:'Казахстан',cn:'Китай',kg:'Кыргызстан',lt:'Литва',nl:'Нидерланды',no:'Норвегия',pl:'Польша',pt:'Португалия',ru:'Россия',ro:'Румыния',us:'США',rs:'Сербия',sk:'Словакия',tr:'Турция',uz:'Узбекистан',fi:'Финляндия',fr:'Франция',hr:'Хорватия',cz:'Чехия',ch:'Швейцария',se:'Швеция',jp:'Япония',be:'Бельгия',in:'Индия',za:'ЮАР',ae:'ОАЭ',ca:'Канада',lv:'Латвия',mx:'Мексика',th:'Таиланд',uy:'Уругвай',gr:'Греция',kw:'Кувейт',ua:'Украина',tm:'Туркменистан',am:'Армения',az:'Азербайджан',ge:'Грузия',md:'Молдова',ee:'Эстония',kr:'Южная Корея',tw:'Тайвань',au:'Австралия',br:'Бразилия',...(data.countryNames || {})};
const defaultCategories = [
  {id:'boiler',title:'Котлы'}, {id:'water',title:'Водогрейные котлы'},
  {id:'steam',title:'Паровые котлы'}, {id:'oil',title:'Термомасляные котлы'},
  {id:'air',title:'Воздухонагреватели'}, {id:'block',title:'Котельные блоки'},
  {id:'burner',title:'Горелочное оборудование'}, {id:'auto',title:'Автоматика и управление'},
];
const seriesById = new Map();
const seriesBySlug = new Map();
for (const group of data.seriesRegistry || []) {
  seriesBySlug.set(group.slug, group.series || []);
  for (const series of group.series || []) if (!seriesById.has(series.id)) seriesById.set(series.id, series);
}
const makersBySlug = new Map((data.manufacturers || []).map(maker => [maker.slug, maker]));
const uniqueRows = [];
const seenUrls = new Set();
for (const row of data.models || []) if (row.url && !seenUrls.has(row.url)) {
  seenUrls.add(row.url); uniqueRows.push(row);
}
const rowsBySlug = new Map();
for (const row of uniqueRows) {
  if (!rowsBySlug.has(row.slug)) rowsBySlug.set(row.slug, []);
  rowsBySlug.get(row.slug).push(row);
}
const brandCollator = new Intl.Collator('ru', {sensitivity:'base'});

export function normalize(value) {
  return String(value ?? '').toLocaleLowerCase('ru-RU').replaceAll('ё', 'е').trim()
    .replace(/[а-я]/g, letter => transliteration[letter] ?? letter);
}
export function getCountryCodes(makerOrSlug) {
  const slug = typeof makerOrSlug === 'string' ? makerOrSlug : makerOrSlug?.slug;
  return [...new Set((data.countries?.[slug] || []).filter(Boolean))];
}
export function countryText(makerOrSlug) {
  const values = getCountryCodes(makerOrSlug);
  return values.length ? values.map(code => countryNames[code] || code.toUpperCase()).join(', ') : 'Страна бренда уточняется';
}
export function brandCompare(a, b) {
  const ar = getCountryCodes(a).includes('ru');
  const br = getCountryCodes(b).includes('ru');
  return Number(br) - Number(ar)
    || brandCollator.compare(String(a.title || a.brand || ''), String(b.title || b.brand || ''))
    || String(a.slug || '').localeCompare(String(b.slug || ''), 'en');
}
export function countryCompare(a, b) {
  return Number(b.code === 'ru') - Number(a.code === 'ru') || a.name.localeCompare(b.name, 'ru');
}
export function manufacturers() { return [...(data.manufacturers || [])].sort(brandCompare); }
export function modelRows() { return uniqueRows; }
export function brandRows(slug) { return rowsBySlug.get(slug) || []; }
export function hasSeries(slug) { return (seriesBySlug.get(slug) || []).length > 0; }
export function brandSearchText(maker) {
  const aliases = Array.isArray(maker.aliases) ? maker.aliases.join(' ') : String(maker.aliases || '');
  return `${maker.title || ''} ${maker.name || ''} ${aliases} ${countryText(maker)}`;
}
export function categories() {
  const result = new Map();
  for (const item of (data.categories?.length ? data.categories : defaultCategories)) {
    if (item.id !== 'all') result.set(item.id, {id:item.id, title:item.title || item.label || item.id});
  }
  // Retain the existing public filter IDs while accepting new payload categories.
  for (const item of defaultCategories) if (!result.has(item.id)) result.set(item.id, item);
  return [...result.values()];
}
export function categoryTitle(id) {
  if (id === 'all' || !id) return 'Все типы';
  return categories().find(item => item.id === id)?.title || ({hw115:'До 115 °C',hw170:'Свыше 115 °C'})[id] || id;
}
export function canonicalCategory(value) {
  if (!value || value === 'all') return '';
  if (categories().some(item => item.id === value)) return value;
  const item = categories().find(item => normalize(item.title) === normalize(value));
  if (item) return item.id;
  return ({'До 115 °C':'hw115','Свыше 115 °C':'hw170','Водогрейные':'water','Паровые':'steam','Термомасляные':'oil','Котловые блоки':'block','Автоматика':'auto','Воздухонагреватели':'air'})[value] || value;
}
function extendCategory(set, id) {
  if (!id || id === 'all') return;
  set.add(id);
  if (id === 'hw115' || id === 'hw170') { set.add('water'); set.add('boiler'); }
  if (id === 'water' || id === 'steam' || id === 'oil') set.add('boiler');
  if (id === 'auto') set.add('automation');
  if (id === 'automation') set.add('auto');
}
export function makerCategoryIds(maker) {
  const set = new Set();
  const lines = Array.isArray(maker.lines) && maker.lines.length ? maker.lines : [maker.line];
  for (const line of lines) extendCategory(set, line);
  for (const series of seriesBySlug.get(maker.slug) || []) {
    const id = series.categoryId;
    if (id === 'auto' && lines.includes('burner')) {
      set.add('burner');
      if (/втоматика|щит/i.test(series.kind || '')) set.add('auto');
    } else extendCategory(set, id);
  }
  return [...set];
}
export function makerTypeText(maker) {
  const lines = Array.isArray(maker.lines) && maker.lines.length ? maker.lines : [maker.line];
  return [...new Set(lines.filter(Boolean).map(categoryTitle))].join(' · ') || 'Оборудование';
}
export function modelCategoryIds(row) {
  const set = new Set();
  const maker = makersBySlug.get(row.slug);
  const series = seriesById.get(row.seriesId);
  const id = row.categoryId || series?.categoryId || canonicalCategory(row.category);
  const lines = maker?.lines || [maker?.line];
  if (id === 'auto' && lines.includes('burner') && !/втоматика|щит/i.test(series?.kind || '')) set.add('burner');
  else extendCategory(set, id);
  return [...set];
}
export function categoryIndex() {
  return manufacturers().map(maker => {
    const lines = makerCategoryIds(maker);
    return {slug:maker.slug,title:maker.title,url:`/${maker.slug}`,type:makerTypeText(maker),
      types:lines.map(categoryTitle),lines,productionCountryCodes:getCountryCodes(maker),
      countryBasis:maker.countryBasis || 'brand-country'};
  });
}
export function brandNav() {
  return manufacturers().map(maker => ({slug:maker.slug,title:maker.title,models:brandRows(maker.slug).length,
    countryCodes:getCountryCodes(maker)}));
}
export function countryIndex() {
  const counts = new Map();
  for (const maker of manufacturers()) for (const code of getCountryCodes(maker)) {
    if (!counts.has(code)) counts.set(code, []);
    counts.get(code).push(maker.slug);
  }
  return [...counts.entries()].map(([code, slugs]) => ({code,name:countryNames[code] || code.toUpperCase(),count:slugs.length,slugs})).sort(countryCompare);
}
export function countryBrands(code) {
  return manufacturers().filter(maker => getCountryCodes(maker).includes(code)).map(maker => ({slug:maker.slug,title:maker.title}));
}
export function matchesCountry(slug, code) {
  const codes = getCountryCodes(slug);
  return !code || code === 'all' || (code === 'unknown' ? codes.length === 0 : codes.includes(code));
}
export function finiteNumber(value) {
  const parsed = typeof value === 'string' ? Number(value.replace(',','.')) : Number(value);
  return value !== null && value !== undefined && value !== '' && Number.isFinite(parsed) ? parsed : null;
}
export function powerInterval(row) {
  if (row.recordType === 'series' || row.sizeId === null || ['burner_thermal_range','manufacturer_declared_range'].includes(row.powerRangeKind)) {
    return [finiteNumber(row.powerMinKw), finiteNumber(row.powerMaxKw)];
  }
  const value = finiteNumber(row.power);
  return [value, value];
}
export function powerIntersects(row, min, max) {
  const requestedMin = finiteNumber(min);
  const requestedMax = finiteNumber(max);
  if (requestedMin === null && requestedMax === null) return true;
  if (requestedMin !== null && requestedMax !== null && requestedMin > requestedMax) return false;
  const [lo, hi] = powerInterval(row);
  // Unknown bounds do not establish that a series meets the requested interval.
  if (lo === null || hi === null) return false;
  return (requestedMax === null || lo <= requestedMax) && (requestedMin === null || hi >= requestedMin);
}
export function modelSearchText(row) {
  const maker = makersBySlug.get(row.slug);
  return [row.model,row.brand,row.manufacturer,row.series,row.article,row.internalCode,row.manufacturerArticle,
    row.productionCountry,row.dgOfficialModel,row.dgConfig,row.dgEngine,row.dgVoltage,row.gpOfficialModel,row.gpFuel,row.gpConfig,row.gpEngine,row.hxType,row.hxRecordLevel,row.hxDN!=null?`DN ${row.hxDN}`:null,row.hxConnection,maker ? brandSearchText(maker) : ''].filter(Boolean).join(' ');
}
export function filterRows(search = {}) {
  const query = normalize(search.q);
  const category = canonicalCategory(search.cat || search.line);
  return uniqueRows.filter(row => (!category || modelCategoryIds(row).includes(category))
    && (!search.brand || row.slug === search.brand)
    && (category!=='heat-exchanger' || !search.hxType || row.hxType===search.hxType)
    && (category!=='gas-generator' || !search.gpFuel || row.gpFuel===search.gpFuel)
    && (category!=='diesel-generator' || !search.dgVoltage || row.dgVoltage===search.dgVoltage)
    && matchesCountry(row.slug, search.country)
    && (category==='heat-exchanger' || powerIntersects(row, search.minPower, search.maxPower))
    && (!query || normalize(modelSearchText(row)).includes(query)));
}
export function filterManufacturers(search = {}, matchingRows) {
  const query = normalize(search.q);
  const category = canonicalCategory(search.cat || search.line);
  const matchedSlugs = new Set((matchingRows || filterRows(search)).map(row => row.slug));
  const powerFiltered = finiteNumber(search.minPower) !== null || finiteNumber(search.maxPower) !== null;
  return manufacturers().filter(maker => (!search.brand || maker.slug === search.brand)
    && (!search.region || search.region === 'all' || maker.region === search.region)
    && matchesCountry(maker.slug, search.country)
    && (!category || makerCategoryIds(maker).includes(category))
    && (!powerFiltered || matchedSlugs.has(maker.slug))
    && (!query || normalize(brandSearchText(maker)).includes(query) || matchedSlugs.has(maker.slug)));
}
export function paginate(rows, requestedPage = 1) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const parsed = Math.floor(Number(requestedPage));
  const page = Math.max(1, Math.min(pages, Number.isFinite(parsed) ? parsed : 1));
  return {page,pages,rows:rows.slice((page - 1) * pageSize, page * pageSize)};
}
export function formatRange(min, max, unit) {
  const lo = finiteNumber(min), hi = finiteNumber(max);
  const format = value => value.toLocaleString('ru-RU');
  if (lo !== null && hi !== null) return `${format(lo)}${lo === hi ? '' : `–${format(hi)}`} ${unit}`;
  if (lo !== null) return `от ${format(lo)} ${unit}`;
  if (hi !== null) return `до ${format(hi)} ${unit}`;
  return '';
}
export function modelMetrics(row) {
  if(row.categoryId==='diesel-generator') return dgMetrics(row);
  if(row.categoryId==='gas-generator') return gpMetrics(row);
  if(row.categoryId==='heat-exchanger') return hxMetrics(row);
  if(row.categoryId==='pump') {
    const values=[];
    if(row.qMaxM3H!=null)values.push(`Qmax ${row.qMaxM3H} м³/ч`);
    if(row.hMaxM!=null)values.push(`Hmax ${row.hMaxM} м`);
    if(row.motorPowerKw!=null)values.push(`P2 ${row.motorPowerKw} кВт`);
    if(row.consumedPowerKw!=null)values.push(`P1 ${row.consumedPowerKw} кВт`);
    if(row.manufacturerArticle)values.push(`Артикул ${row.manufacturerArticle}`);
    if(!values.length)values.push('Гидравлические параметры уточняются');
    return values;
  }
  if(row.categoryId==='expansion') {
    const values=[];
    if(row.volumeLiters!=null)values.push(`Объём ${row.volumeLiters} л`);
    if(row.maxWorkingPressureBar!=null)values.push(`Pmax ${row.maxWorkingPressureBar} бар`);
    if(row.prechargeBar!=null)values.push(`Предзаряд ${row.prechargeBar} бар`);
    if(row.connection)values.push(`Присоединение ${row.connection}`);
    if(row.manufacturerArticle)values.push(`Артикул ${row.manufacturerArticle}`);
    return values.length?values:['Характеристики уточняются'];
  }
  const series = row.recordType === 'series' || row.sizeId === null;
  const power = (series || ['burner_thermal_range','manufacturer_declared_range'].includes(row.powerRangeKind)) ? formatRange(row.powerMinKw,row.powerMaxKw,'кВт') : formatRange(row.power,row.power,'кВт');
  const steam = series ? formatRange(row.steamMinKgH,row.steamMaxKgH,'кг/ч') : formatRange(row.steam,row.steam,'кг/ч');
  const values = [power,steam];
  if (row.manufacturerArticle) values.push(`Артикул ${row.manufacturerArticle}`);
  if (row.pressureNote) values.push(row.pressureNote);
  else if (row.pressure !== null && row.pressure !== undefined) values.push(`${row.pressure} бар`);
  return values.filter(Boolean);
}
