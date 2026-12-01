import {dgFacts} from '/assets/diesel-generator-stage12.js';
import {gpFacts} from '/assets/gas-generator-stage11.js';
import {hxFacts} from '/assets/heat-exchanger-stage10.js';
/* Shared pure view: used by the browser and the static release renderer. */
export function buildModelView(h, {Link, LeadForm, Configurator, data, row, brand, series, reviewRequired = false}) {
  const n=(v)=>v==null?'Не указано':Number(v).toLocaleString('ru-RU',{maximumFractionDigits:3});
  const range=(lo,hi,unit)=>lo==null&&hi==null?'Не указано':lo==null?`до ${n(hi)} ${unit}`:hi==null?`от ${n(lo)} ${unit}`:lo===hi?`${n(lo)} ${unit}`:`${n(lo)}–${n(hi)} ${unit}`;
  const seriesRecord=row.recordType==='series';
  const reviewNote=row.reviewNote||(reviewRequired?(row.verificationNote||(row.recordType==='series'?'Серия требует сверки с официальным источником':'Параметры модели требуют сверки с официальным источником')):'');
  const categoryLabels={water:'Водогрейные котлы',hw115:'Водогрейные котлы до 115 °C',hw170:'Котлы на перегретой воде',steam:'Паровые котлы',oil:'Термомасляные котлы',air:'Воздухонагреватели',auto:'Комплектующие и автоматика'};
  const category=categoryLabels[row.category]||row.category;
  const labels=Object.fromEntries(data.fuels.map(x=>[x.id,x.title]));
  const facts=[];
  if(row.categoryId==='pump') {
    if(row.qMaxM3H!=null)facts.push(['Максимальный расход',`${n(row.qMaxM3H)} м³/ч`]);
    if(row.hMaxM!=null)facts.push(['Максимальный напор',`${n(row.hMaxM)} м`]);
    if(row.motorPowerKw!=null)facts.push(['Мощность двигателя (P2)',`${n(row.motorPowerKw)} кВт`]);
    if(row.consumedPowerKw!=null)facts.push(['Потребляемая электрическая мощность (P1)',`${n(row.consumedPowerKw)} кВт`]);
    if(row.nominalDiameterDN!=null)facts.push(['Условный проход',`DN ${n(row.nominalDiameterDN)}`]);
    if(row.connection)facts.push(['Присоединение',row.connection]);
    if(row.installationLengthMm!=null)facts.push(['Монтажная длина',`${n(row.installationLengthMm)} мм`]);
    if(row.weightKg!=null)facts.push(['Масса',`${n(row.weightKg)} кг`]);
    if(row.manufacturerArticle)facts.push(['Артикул производителя',row.manufacturerArticle]);
    if(row.pressureKind==='max_working_pressure_bar'&&row.pressure!=null)facts.push(['Максимальное рабочее давление',`${n(row.pressure)} бар`]);
    if(row.tempMaxC!=null)facts.push(['Максимальная температура среды',`${n(row.tempMaxC)} °C`]);
    if(row.pumpDataNote)facts.push(['Примечание к параметрам',row.pumpDataNote]);
    facts.push(['Подтверждённость',row.verificationStatus==='published_model_data_verified'?'Модель и приведённые параметры сверены с опубликованной таблицей':'Подтверждено только обозначение исполнения; гидравлические параметры уточняются']);
  } else if(row.categoryId==='diesel-generator') {
    facts.push(...dgFacts(row));
  } else if(row.categoryId==='gas-generator') {
    facts.push(...gpFacts(row));
  } else if(row.categoryId==='heat-exchanger') {
    facts.push(...hxFacts(row));
  } else if(row.categoryId==='expansion') {
    if(row.volumeLiters!=null)facts.push(['Номинальный объём',`${n(row.volumeLiters)} л`]);
    if(row.maxWorkingPressureBar!=null)facts.push(['Максимальное рабочее давление',`${n(row.maxWorkingPressureBar)} бар`]);
    if(row.prechargeBar!=null)facts.push(['Предварительное давление',`${n(row.prechargeBar)} бар`]);
    if(row.connection)facts.push(['Присоединение',row.connection]);
    if(row.diameterMm!=null)facts.push(['Диаметр корпуса',`${n(row.diameterMm)} мм`]);
    if(row.heightMm!=null)facts.push(['Высота',`${n(row.heightMm)} мм`]);
    if(row.weightKg!=null)facts.push(['Масса',`${n(row.weightKg)} кг`]);
    if(row.tempMaxC!=null)facts.push(['Максимальная температура среды',`${n(row.tempMaxC)} °C`]);
    if(row.application)facts.push(['Назначение',row.application]);
    if(row.membraneMaterial)facts.push(['Мембрана',row.membraneMaterial]);
    if(row.manufacturerArticle)facts.push(['Артикул / обозначение производителя',row.manufacturerArticle]);
    if(row.vesselDataNote)facts.push(['Примечание к параметрам',row.vesselDataNote]);
    facts.push(['Подтверждённость','Наименование и указанные значения по опубликованной таблице. Проверить подбор к системе по расчёту.']);
  } else {
  if(seriesRecord) {
    if(row.powerMinKw!=null||row.powerMaxKw!=null)facts.push(['Диапазон мощности серии',range(row.powerMinKw,row.powerMaxKw,'кВт')]);
    if(row.steamMinKgH!=null||row.steamMaxKgH!=null)facts.push(['Диапазон паропроизводительности',range(row.steamMinKgH,row.steamMaxKgH,'кг/ч')]);
  } else {
    if(row.powerRangeKind!=='burner_thermal_range')facts.push(['Номинальная мощность',row.power==null?'Не указано':`${n(row.power)} кВт`]);
    if(row.powerRangeKind)facts.push([row.powerRangeKind==='burner_thermal_range'?'Диапазон тепловой мощности горелки':row.powerRangeKind==='nominal_setting_range'?'Диапазон номинальной настройки':'Диапазон мощности по источнику',range(row.powerMinKw,row.powerMaxKw,'кВт')]);
    if(row.steam!=null)facts.push(['Паропроизводительность',`${n(row.steam)} кг/ч`]);
  }
  const pressureLabel=row.pressureKind==='design_pressure_bar'?'Проектное давление':row.pressureKind==='max_working_pressure_bar'?'Максимальное рабочее давление':'Давление по источнику';
  const pressure=row.pressureKind==='design_pressure_bar'||row.pressureKind==='max_working_pressure_bar'?`${n(row.pressure)} бар`:(row.pressureNote||series?.pressureNote||(row.pressure==null?'Не указано':`${n(row.pressure)} бар; тип параметра требует уточнения`));
  facts.push([pressureLabel,pressure],['Максимальная температура',row.tempMaxC==null?'Не указано':`${n(row.tempMaxC)} °C`]);
  if(row.safetyTempMaxC!=null)facts.push(['Предельная температура безопасности',`${n(row.safetyTempMaxC)} °C`]);
  const fuels=row.fuels||series?.fuels||[];
  facts.push(['Топливо',row.fuelNote||series?.fuelNote||(fuels.length?fuels.map(x=>labels[x]||x).join(', '):'Не указано')]);
  if(row.noxClass!=null)facts.push(['Класс NOx по источнику',String(row.noxClass)]);
  if(row.dimensionsMm){let d=row.dimensionsMm;facts.push(['Габариты: ширина × глубина × высота',`${n(d.width)} × ${n(d.depth??d.length)} × ${n(d.height)} мм`]);}
  if(row.weightKg!=null)facts.push(['Масса',`${n(row.weightKg)} кг`]);
  if(row.waterVolumeL!=null)facts.push(['Объём воды',`${n(row.waterVolumeL)} л`]);
  if(row.manufacturerArticle)facts.push(['Артикул производителя',row.manufacturerArticle]);
  facts.push(['Страна изготовления',row.productionCountry?(data.countryNames[row.productionCountry]||row.productionCountry):'Не подтверждена для этой модели']);
  }
  const sourceUrls=['pump','expansion','heat-exchanger','gas-generator','diesel-generator'].includes(row.categoryId)?[]:[...new Set((row.sourceUrls||[]).filter(x=>/^https?:\/\//.test(x)))];
  const a=(to,children,props={})=>h(Link,{to,...props},children);
  const field=(label,value)=>h('div',{className:'flex justify-between gap-4 border-b border-line pb-2'},h('dt',{className:'text-muted'},label),h('dd',{className:'text-right'},value));
  return h('main',{id:'kp6-main',tabIndex:-1,className:'mx-auto max-w-6xl px-4 py-8','data-record-type':row.recordType},
    h('nav',{className:'text-sm text-muted','aria-label':'Хлебные крошки'},
      a('/','Главная',{className:'hover:text-ink'}),h('span',{},' / '),a('/modeli/','Модели и серии',{className:'hover:text-ink'}),h('span',{},' / '),
      a('/manufacturers/$slug',row.brand,{params:{slug:row.slug},className:'hover:text-ink'}),h('span',{},' / '),h('span',{className:'text-ink'},row.model)),
    h('h1',{className:'mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl'},row.model),
    h('p',{className:'mt-2 text-sm text-muted'},`${row.brand} · ${row.categoryId==='gas-generator'?(row.gpRecordLevel||'исполнение').toLowerCase():row.categoryId==='heat-exchanger'?(row.hxRecordLevel||'типоразмер').toLowerCase():seriesRecord?'серия оборудования':'модель'} · ${category}`),
    reviewNote?h('p',{className:'mt-4 rounded-sm border border-line bg-chip p-4 text-sm',role:'note'},reviewNote):null,
    h('div',{className:'mt-4 flex flex-wrap gap-3'},
      row.categoryId==='diesel-generator'?h('a',{href:'/modeli/?cat=diesel-generator',className:'inline-flex h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-on-accent'},'Сравнить ДГУ'):row.categoryId==='gas-generator'?h('a',{href:'/modeli/?cat=gas-generator',className:'inline-flex h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-on-accent'},'Сравнить ГПЭС'):row.categoryId==='heat-exchanger'?h('a',{href:'/modeli/?cat=heat-exchanger&hxType='+encodeURIComponent(row.hxType||''),className:'inline-flex h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-on-accent'},'Сравнить по конструкции'):reviewNote?h('a',{href:'#request',className:'inline-flex h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-on-accent'},'Задать вопрос по серии'):h('a',{href:'#equipment-configuration',onClick:()=>window.dispatchEvent(new CustomEvent('kotly:show-analogs',{detail:row.id})),className:'inline-flex h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-on-accent'},'Подобрать аналоги'),
      h('a',{href:'#equipment-configuration',className:'inline-flex h-11 items-center rounded-full border border-line px-5 text-sm font-semibold'},'Инженерное решение')),
    seriesRecord?h('p',{className:'mt-4 rounded-sm bg-chip p-3 text-sm'},'Это карточка серии. Диапазоны относятся к линейке; параметры конкретного типоразмера выбираются по паспорту.'):null,
    Configurator?h(Configurator,{row}):null,
    h('div',{className:'mt-6 grid gap-6 lg:grid-cols-[1fr_360px]'},
      h('section',{className:'rounded-sm border border-line bg-surface p-5'},
        series?.image?h('figure',{},h('img',{src:series.image,alt:`Иллюстрация серии ${row.series}`,className:'mb-2 h-56 w-full rounded-sm object-cover'}),h('figcaption',{className:'mb-4 text-xs text-muted'},'Иллюстрация серии. Геометрия и комплектация зависят от исполнения.')):null,
        h('h2',{className:'text-lg font-bold'},seriesRecord?'Параметры серии':'Характеристики модели'),
        h('dl',{className:'mt-3 grid gap-2 text-sm sm:grid-cols-2'},facts.map(([k,v])=>field(k,v))),
        row.categoryId==='pump'&&row.flowHeadPoints?.length?h('div',{className:'mt-5 overflow-x-auto'},h('h3',{className:'mb-2 font-semibold'},'Опубликованная таблица Q–H'),h('table',{className:'w-full border-collapse text-sm'},h('thead',{},h('tr',{},h('th',{className:'border-b border-line px-3 py-2 text-left'},'Расход Q, м³/ч'),h('th',{className:'border-b border-line px-3 py-2 text-left'},'Напор H, м'))),h('tbody',{},row.flowHeadPoints.map(point=>h('tr',{},h('td',{className:'border-b border-line px-3 py-1'},n(point.flowM3H)),h('td',{className:'border-b border-line px-3 py-1'},n(point.headM))))))):null,
        row.fuelCondition?h('p',{className:'mt-4 text-sm text-muted'},row.fuelCondition):null,
        row.powerRangeKind==='nominal_setting_range'?h('p',{className:'mt-3 text-sm text-muted'},'Диапазон номинальной настройки не обозначает глубину модуляции горелки.'):null,
        row.powerRangeKind==='burner_thermal_range'?h('p',{className:'mt-3 text-sm text-muted'},'Показан диапазон тепловой мощности горелки. Подбор к котлу проверяется по рабочей диаграмме с учётом сопротивления топки.'):null,
        series?.summary?h('p',{className:'mt-4 text-sm leading-relaxed text-muted'},series.summary):null,
        sourceUrls.length?h('section',{className:'mt-5 border-t border-line pt-4'},h('h2',{className:'text-lg font-bold'},'Источники характеристик'),
          h('p',{className:'mt-2 text-xs text-muted'},row.sourceCheckedAt?`Дата сверки указанных источников: ${row.sourceCheckedAt}. Характеристики выбранного исполнения проверяются по его паспорту.`:'Ссылки сохранены из исходного каталога; актуальность всех характеристик требует сверки с паспортом.'),
          h('ul',{className:'mt-2 grid gap-2 text-sm'},sourceUrls.map((url,i)=>h('li',{},h('a',{href:url,target:'_blank',rel:'noopener noreferrer',className:'text-accent underline'},`${/\.pdf(?:$|\?)/i.test(url)?'Каталог или паспорт PDF':'Источник'} ${i+1}: ${new URL(url).hostname}`))))):null),
      h('aside',{className:'flex flex-col gap-4'},
        h('section',{className:'rounded-sm border border-line bg-surface p-5'},h('h2',{className:'text-lg font-bold'},'Бренд и производитель'),
          a('/manufacturers/$slug',row.brand,{params:{slug:row.slug},className:'mt-2 inline-block font-semibold text-accent hover:underline'}),
          brand?h('p',{className:'mt-1 text-sm text-muted'},brand.name):null,
          brand?h('p',{className:'mt-2 text-xs text-muted'},`Страна бренда / производителя: ${brand.place}`):null,
          a('/modeli/marki/$brand',`Все модели и серии ${row.brand} →`,{params:{brand:row.slug},className:'mt-3 inline-block text-sm text-accent hover:underline'})),
        h('section',{id:'request',className:'rounded-sm border border-line bg-surface p-5'},h('h2',{className:'mb-3 text-lg font-bold'},'Запросить подбор'),
          h(LeadForm,{row,context:{intent:'request',seriesId:row.seriesId,sizeId:row.sizeId??undefined,categoryId:series?.categoryId},submitLabel:'Получить подбор'})))));
}
