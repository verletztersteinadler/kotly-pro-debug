/** Expanded constructor UI. Pure helpers do not read globals or send requests. */
export const SYSTEM_LABELS = Object.freeze({
  'fuel-supply':'Топливоподготовка и подача топлива', circulation:'Сетевые и циркуляционные насосы',
  'heat-exchanger':'Теплообменники и разделение контуров', makeup:'Подпитка, расширение и поддержание давления',
  feedwater:'Питательные насосы и ёмкости', deaerator:'Деаэрация', condensate:'Сбор и возврат конденсата',
  blowdown:'Продувка и обработка стоков', treatment:'Химводоподготовка / водоподготовка',
  economizer:'Экономайзер / теплоутилизатор', flues:'Газоходы и дымовая труба', ventilation:'Воздух горения и вентиляция',
  electrical:'Электроснабжение и щиты', automation:'КИПиА, автоматика и защиты', scada:'Диспетчеризация / SCADA',
  metering:'Учёт воды, топлива и энергии', environment:'Экологические мероприятия',
  'reserve-power':'Резервное электроснабжение', fire:'Пожарная безопасность',
  'thermal-circulation':'Циркуляция термомасла', 'thermal-expansion':'Расширение и заполнение термомасляного контура',
  'thermal-fluid':'Выбор и контроль термомасла',
});
const MODE_SYSTEMS = {
  water: new Set(['circulation','heat-exchanger','makeup']),
  steam: new Set(['feedwater','deaerator','condensate','blowdown']),
  oil: new Set(['thermal-circulation','thermal-expansion','thermal-fluid']),
};
const COMPONENT_SYSTEMS = { burner:'fuel-supply', pump:null, expansion:'makeup', 'heat-exchanger':'heat-exchanger',
  'water-treatment':'treatment', automation:'automation', 'gas-regulation':'fuel-supply', chimney:'flues',
  'steam-condensate':'condensate', 'pressure-maintenance':'makeup', 'diesel-generator':'reserve-power' };
const SLOT_LABELS = {burner:'горелка',pump:'насосная группа',expansion:'расширительный бак','heat-exchanger':'теплообменник',
  'water-treatment':'водоподготовка',automation:'автоматика','gas-regulation':'газорегуляторное оборудование',chimney:'дымовая труба',
  'steam-condensate':'пароконденсатное оборудование','pressure-maintenance':'поддержание давления','diesel-generator':'резервная ДГУ'};
// Explicit references to existing option keys. These are request-consistency
// prompts, not a bill-of-materials inference or an instruction to price them.
const PRICE_OPTION_SYSTEMS = Object.freeze({
  'Блок диспетчеризации GSM': {systemId:'scada',modes:['water','steam']},
  'Блок диспетчеризации SCADA': {systemId:'scada',modes:['water','steam']},
  'Нез-мый котловой контур': {systemId:'heat-exchanger',modes:['water']},
  'Блок ГВС (теплооб)': {systemId:'heat-exchanger',modes:['water']},
  'ГРУ': {systemId:'fuel-supply',modes:['water','steam']},
  'ХВО обратный осмос': {systemId:'treatment',modes:['water']},
  'ХВО (умягчение)': {systemId:'treatment',modes:['steam']},
  'ХВО (деминерализация)': {systemId:'treatment',modes:['steam']},
  'ХВО (обратный осмос)': {systemId:'treatment',modes:['steam']},
  'Бак расширительный': {systemId:'thermal-expansion',modes:['oil']},
  'Бак для слива теплоносителя': {systemId:'thermal-expansion',modes:['oil']},
  ...Object.fromEntries([10,15,20,25,30,40].map(height=>[`Труба дымовая высотой ${height}м`,{systemId:'flues',modes:['water','steam']}])),
  ...Object.fromEntries([20,30,40].map(height=>[`Труба ${height}м`,{systemId:'flues',modes:['oil']}])),
});
const REFERENCE_OPTION_LABELS = Object.freeze({gsm:'Блок диспетчеризации GSM',scada:'Блок диспетчеризации SCADA',
  independent_boiler_circuit:'Нез-мый котловой контур',dhw_heat_exchanger:'Блок ГВС (теплооб)',gas_regulation:'ГРУ',
  reverse_osmosis:'ХВО (обратный осмос)',water_softening:'ХВО (умягчение)',demineralisation:'ХВО (деминерализация)',
  expansion_tank:'Бак расширительный',drain_tank:'Бак для слива теплоносителя',
  ...Object.fromEntries([10,15,20,25,30,40].map(height=>[`chimney_${height}m`,`Труба дымовая высотой ${height}м`]))});
const MEDIUM_LABELS = {unspecified:'Уточнить',water:'Вода','water-glycol':'Водный раствор гликоля',steam:'Пар','thermal-oil':'Термомасло'};
const PRESSURE_LABELS = {unspecified:'Уточнить отсчёт',gauge:'Избыточное',absolute:'Абсолютное'};
const ru = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3});
const n = value => value == null ? 'уточнить' : ru.format(value);
const unitLabel = unit => unit === 'kg/h' ? 'кг/ч' : 'кВт';
const statusLabel = status => ({match:'Совпадение по заполненным критериям',needs_review:'Нужны дополнительные данные',conflict:'Есть несоответствия',unavailable:'Недостаточно исходных данных'}[status] || 'Требует проверки');

export function validateTechnicalInputs(raw, core) {
  if (raw.medium === 'water-glycol' && raw.glycolPercent?.trim() && core.parseNumber(raw.glycolPercent,{min:0,max:100}) == null)
    return 'Укажите концентрацию гликоля числом от 0 до 100 % или оставьте поле пустым для уточнения.';
  if (raw.mode === 'steam' && raw.steamCondition === 'superheated' && !raw.steamTemperature?.trim())
    return 'Для перегретого пара укажите требуемую температуру или выберите «Уточнить» в поле состояния пара.';
  return null;
}

/** Guidance is a checklist for a request, never a normative completeness verdict. */
export function getSystemsGuidance(raw, draft) {
  const selected = new Set(Array.isArray(raw?.systems) ? raw.systems : []), d = draft?.inputs || {}, components = draft?.components || {};
  const kind = d.kind || raw?.mode || 'water', rows = [], suggested = [];
  const add = (code,text,systemId=null) => {
    rows.push({code,text,systemId});
    if (systemId && !selected.has(systemId) && !suggested.includes(systemId)) suggested.push(systemId);
  };
  for (const id of selected) for (const [mode,ids] of Object.entries(MODE_SYSTEMS)) if (ids.has(id) && mode !== kind)
    add('other_mode_'+id,`В запросе сохранена система «${SYSTEM_LABELS[id]}» из другого типа котельной. Уточните её назначение; выбранные данные не удалены.`);
  if (kind === 'water') {
    if (!selected.has('circulation')) add('water_pumps','Задайте сетевой и котловой контуры и рабочие точки насосов.','circulation');
    if (d.circuit === 'closed') add('closed_circuit','Закрытый контур: уточните компенсацию расширения, подпитку и поддержание давления; объём бака определяется расчётом.','makeup');
    if (d.circuit === 'open') add('open_circuit','Открытый контур: уточните схему компенсации расширения и подпитки. Мембранный бак не назначается автоматически.','makeup');
    if (d.circuit === 'unspecified') add('circuit_missing','Тип контура ещё не выбран. Уточните его перед определением расширительного оборудования.');
    if (d.hydraulic === 'exchanger') add('independent','Выбрано присоединение через теплообменник: задайте температуры и давления обеих сторон.','heat-exchanger');
    if (d.hydraulic === 'separator') add('separator','Гидравлический разделитель: задайте первичный и вторичные расходы; насосные группы проверяются отдельно.','circulation');
    if (d.dhw) add('dhw','ГВС включено: укажите расход/нагрузку и способ приготовления горячей воды. Схему и необходимость теплообменника согласовать отдельно.');
  } else if (kind === 'steam') {
    for (const [id,text] of [['feedwater','Для паровой котельной уточните параметры питательной воды и рабочих/резервных питательных насосов.'],['condensate','Уточните долю возврата конденсата, давление, температуру и состав оборудования сбора.'],['blowdown','Уточните продувку, теплоутилизацию и отвод стоков по выбранным котлам.'],['treatment','Водоподготовка для паровых котлов определяется анализом исходной воды и требованиями выбранных моделей.']]) add('steam_'+id,text,id);
  } else if (kind === 'oil') {
    add('oil_circulation','Термомасло: задайте расход, напор, вязкость и допустимый режим циркуляционных насосов.','thermal-circulation');
    add('oil_expansion','Термомасляный контур: уточните расширение, заполнение и слив, тип расширительной ёмкости и требования к инертной среде по проекту.','thermal-expansion');
    add('oil_fluid','Укажите марку теплоносителя и допустимые рабочую/плёночную температуры из его документации.','thermal-fluid');
    if (selected.has('treatment')) add('oil_water','Выбран раздел водоподготовки: для термомасляного контура уточните, к какому вспомогательному водяному потребителю он относится.');
  }
  const allElectric = d.fuel === 'electric' && (!d.reserveFuel || d.reserveFuel === 'electric');
  if (allElectric && (components.burner || components.chimney || selected.has('fuel-supply') || selected.has('flues')))
    add('electric_combustion','Указано только электрическое питание, но сохранены топливные/дымовые разделы или оборудование. Уточните, относятся ли они к отдельному резервному агрегату.');
  if (d.fuel && !allElectric) {
    if (!selected.has('fuel-supply')) add('combustion_fuel','Для выбранного топлива уточните подачу, хранение/редуцирование и условия внешней горелки по паспорту котла.','fuel-supply');
    if (!selected.has('flues')) add('combustion_flues','Для оборудования со сгоранием топлива уточните газоходы и дымовую трубу расчётом.','flues');
  }
  if (d.reserveFuel && d.reserveFuel !== d.fuel) add('reserve_fuel','Резервное топливо задано: подтвердите исполнение котла, горелки и переключение топливных трактов.');
  for (const [slot,selection] of Object.entries(components)) {
    if (!selection) continue;
    let id = COMPONENT_SYSTEMS[slot];
    if (slot === 'pump') id = kind === 'steam' ? 'feedwater' : kind === 'oil' ? 'thermal-circulation' : 'circulation';
    if (kind === 'oil' && ['expansion','pressure-maintenance'].includes(slot)) id = 'thermal-expansion';
    if (id && !selected.has(id)) add('component_without_system_'+slot,`В комплектации есть ${SLOT_LABELS[slot] || slot}, но раздел «${SYSTEM_LABELS[id]}» не отмечен. Согласуйте состав запроса.`,id);
  }
  // Selecting a priced option must not silently change systems, prices or
  // engineering inputs. Expose the mismatch and let the user add sections.
  const pricedOptions = [...new Set((Array.isArray(draft?.priceOptions) ? draft.priceOptions.filter(key=>typeof key==='string') : []).map(key=>{
    if(kind==='oil' && /^chimney_(20|30|40)m$/.test(key))return 'Труба '+key.match(/\d+/)[0]+'м';
    if(kind==='water' && key==='reverse_osmosis')return 'ХВО обратный осмос';
    return REFERENCE_OPTION_LABELS[key]||key;
  }))];
  for (const key of pricedOptions) {
    const rule = Object.hasOwn(PRICE_OPTION_SYSTEMS,key) ? PRICE_OPTION_SYSTEMS[key] : null;
    if (!rule) continue;
    if (!rule.modes.includes(kind)) {
      add('priced_option_other_mode_'+key,`Сохранена ценовая опция «${key}» из другого типа котельной. Уточните её назначение; опция и состав систем автоматически не изменяются.`);
      continue;
    }
    if (!selected.has(rule.systemId)) add('priced_option_without_system_'+key,
      `Выбрана ценовая опция «${key}», но раздел «${SYSTEM_LABELS[rule.systemId]}» не отмечен. Согласуйте состав запроса.`,rule.systemId);
    if (key === 'Блок ГВС (теплооб)' && !d.dhw) add('priced_dhw_without_requirement',
      'Выбрана ценовая опция «Блок ГВС (теплооб)», но ГВС не включено в требования. Уточните потребность и нагрузку ГВС; отметка и нагрузка не назначаются автоматически.');
    if (key === 'Нез-мый котловой контур' && d.hydraulic !== 'exchanger') add('priced_independent_without_scheme',
      'Выбрана ценовая опция «Нез-мый котловой контур», но в требованиях не задано присоединение через теплообменник. Согласуйте гидравлическую схему.');
  }
  if (raw?.automation === 'dispatch' && !selected.has('scada')) add('dispatch','Выбрана диспетчеризация, но раздел SCADA не отмечен.','scada');
  return {kind,selected:[...selected].filter(id=>SYSTEM_LABELS[id]),rows,suggested};
}

export function buildSystemsText(raw,draft,pumps=[]) {
  const result=getSystemsGuidance(raw,draft), activeRoles=result.kind==='steam'?['feedwater','condensate']:result.kind==='oil'?['thermal-oil']:['network','circulation','makeup'];
  const allModeRoles=['network','circulation','makeup','feedwater','condensate','thermal-oil'];
  const inactive=pumps.filter(p=>allModeRoles.includes(p.role)&&!activeRoles.includes(p.role));
  return ['СОГЛАСОВАНИЕ ИНЖЕНЕРНЫХ СИСТЕМ',
    'Все отмеченные разделы: '+(result.selected.map(id=>SYSTEM_LABELS[id]).join('; ')||'не выбраны')+'.',
    ...result.rows.map(row=>'Уточнить: '+row.text),
    ...(inactive.length?['Сохранены насосные группы другого режима (не включены в расчёт текущего режима): '+inactive.map(p=>`${p.id}: ${p.fluid || p.role}; Q ${p.totalFlow || 'уточнить'} ${p.flowUnit}; H ${p.headM || 'уточнить'} м; ${p.dutyUnits} рабочих + ${p.standbyUnits} резервных`).join('; ')+'.']:[]),
    'Этот перечень фиксирует выбранные разделы и вопросы для проверки. Он не подтверждает полноту проекта или совместимость оборудования.'
  ].join('\n');
}

export function createConstructorUI({React,h,core,data,store,selection}) {
  const e=h, note=text=>e('p',{className:'kp5-note'},text);
  const select=(label,value,onChange,options)=>e('label',{className:'kp5-field'},label,e('select',{value,onChange:event=>onChange(event.target.value)},options.map(([id,label])=>e('option',{value:id,key:id},label))));
  function TechnicalFields({raw,onPatch}) {
    const mediumOptions=[['unspecified','Уточнить'],...(raw.mode==='water'?[['water','Вода'],['water-glycol','Водный раствор гликоля']]:raw.mode==='steam'?[['steam','Пар']]:[['thermal-oil','Термомасло']])];
    if(raw.medium&&!mediumOptions.some(([id])=>id===raw.medium)) mediumOptions.push([raw.medium,(MEDIUM_LABELS[raw.medium]||raw.medium)+' — проверить для выбранного типа']);
    return e('section',{className:'kp5-section','aria-label':'Уточнение среды и давления'},
      e('h3',{},'Среда и отсчёт давления'),e('div',{className:'kp5-grid'},
        select('Теплоноситель',raw.medium||'unspecified',medium=>onPatch({medium}),mediumOptions),
        select('Отсчёт рабочего давления',raw.pressureReference||'unspecified',pressureReference=>onPatch({pressureReference}),Object.entries(PRESSURE_LABELS)),
        raw.medium==='water-glycol'?e('label',{className:'kp5-field'},'Концентрация гликоля, %',e('input',{type:'text',inputMode:'decimal',value:raw.glycolPercent||'',maxLength:20,placeholder:'Уточнить',onChange:event=>onPatch({glycolPercent:event.target.value})})):null),
      note('Абсолютное и избыточное давление сравниваются только при одинаковом отсчёте. Если у модели он не указан, результат требует проверки.'),
      raw.medium==='water-glycol'?note('Тип гликоля, метод задания концентрации и допустимость применения у выбранной модели подтвердите по документации.'):null);
  }
  function Balance({draft}) {
    const b=selection.capacityBalance(draft,data), u=unitLabel(b.unit);
    return e('div',{className:'kp5-balance'},e('h3',{},'Баланс производительности'),
      e('dl',{},[['Всего / рабочих / резервных',`${n(b.totalBoilers)} / ${n(b.workingBoilers)} / ${n(b.reserveBoilers)}`],
        ['Потребность объекта',`${n(b.loadValue)} ${u}`],['Требование к одному рабочему котлу',`${n(b.requiredPerWorkingBoiler)} ${u}`],
        ['Рабочая производительность по каталогу',b.workingCapacity==null?'Модель не определена':`${n(b.workingCapacity)} ${u}`],
        ['Установленная производительность по каталогу',b.installedCapacity==null?'Модель не определена':`${n(b.installedCapacity)} ${u}`]]
        .map(([label,value])=>e('div',{key:label},e('dt',{},label),e('dd',{},value)))),
      b.capacityBasis==='nominal_setting_upper'?note('Для выбранной модели показана верхняя граница номинальной настройки. Требуемое исполнение и настройки ещё нужно подтвердить.'):null,
      note('Расчёт для группы одинаковых котлов. Резервные агрегаты не покрывают расчётную нагрузку в нормальном режиме.'),
      b.issues?.length?e('ul',{className:'kp5-issues'},b.issues.map((x,i)=>e('li',{key:x.code||i},x.text||String(x)))):null);
  }
  function BoilerCandidates() {
    const [draft]=store.useSharedDraft(React),[query,setQuery]=React.useState(''),[manufacturer,setManufacturer]=React.useState(''),[country,setCountry]=React.useState(''),[includeConflicts,setIncludeConflicts]=React.useState(false),[page,setPage]=React.useState(0);
    React.useEffect(()=>{setManufacturer('');setCountry('');setPage(0);},[draft.inputs.kind]);
    const result=React.useMemo(()=>selection.findBoilerCandidates(draft,data,{query,manufacturerSlug:manufacturer,countryCode:country,includeConflicts}),[draft,query,manufacturer,country,includeConflicts]);
    const pageSize=12, pages=Math.max(1,Math.ceil(result.candidates.length/pageSize)), current=Math.min(page,pages-1), shown=result.candidates.slice(current*pageSize,(current+1)*pageSize);
    const selected=draft.primary?.modelId?selection.evaluateBoilerCandidate(draft.primary.modelId,draft,data):null;
    const apply=setter=>value=>{setter(value);setPage(0);};
    return e('section',{className:'kp5-section kp5-candidates','data-boiler-candidates':'stage05'},e('h2',{},'Подбор конкретной модели котла'),
      note('Отбор по данным каталога: тип, производительность рабочих котлов, оба вида топлива, давление, температура и среда. Совпадение критериев ещё требует инженерной проверки.'),
      e(Balance,{draft}),
      selected?e('div',{className:'kp5-selected '+(selected.status==='conflict'?'kp5-conflict':'')},e('h3',{},'Выбранная модель'),
        e('p',{},selected.model?.brand||selected.manufacturer?.title||'', ' ',selected.model?.model||draft.primary.modelId),
        e('strong',{},statusLabel(selected.status)),
        selected.issues?.length?e('ul',{},selected.issues.map((x,i)=>e('li',{key:x.code||i},x.text))):null,
        e('button',{type:'button',onClick:()=>store.updateDraft(d=>core.removePrimary(d,data))},'Снять выбор модели')):null,
      e('div',{className:'kp5-grid'},
        e('label',{className:'kp5-field'},'Поиск модели или производителя',e('input',{type:'search',value:query,maxLength:120,onChange:event=>apply(setQuery)(event.target.value),placeholder:'Название модели / бренда'})),
        select('Страна бренда / производителя',country,apply(setCountry),[['','Все страны'],...(result.countries||[]).map(row=>[row.code,row.title])]),
        select('Производитель котла',manufacturer,apply(setManufacturer),[['','Все производители'],...(result.manufacturers||[]).map(row=>[row.slug,row.title||row.name||row.slug])])),
      note('Страна относится к справочнику бренда/производителя. Место выпуска конкретного исполнения проверяется отдельно. Российские производители показаны первыми, затем — по алфавиту.'),
      e('label',{className:'kp5-check'},e('input',{type:'checkbox',checked:includeConflicts,onChange:event=>apply(setIncludeConflicts)(event.target.checked)}),'Показать модели с несоответствиями для сравнения'),
      e('p',{className:'kp5-count',role:'status'},`Найдено ${result.candidates.length}. Совпадение критериев: ${result.counts.match}; требуют данных: ${result.counts.needs_review}; с несоответствиями: ${result.counts.conflict}.`),
      note(`Серии без конкретного типоразмера (${result.seriesCount || 0}) и карточки на редакционной проверке (${result.excludedEditorial || 0}) не используются для автоматического назначения модели.`),
      shown.length?e('div',{className:'kp5-result-list'},shown.map(row=>e('article',{className:'kp5-result',key:row.model.id},
        e('p',{className:'kp5-brand'},row.manufacturer?.title||row.manufacturer?.name||row.model.brand||row.model.slug),
        e('h3',{},row.model.model),e('span',{className:'kp5-tag '+(row.status==='conflict'?'kp5-tag-conflict':'')},statusLabel(row.status)),
        e('p',{},`Производительность по каталогу: ${n(row.nominalValue)} ${unitLabel(row.unit)}.`),
        row.model.powerRangeKind==='nominal_setting_range'?note('Верхняя граница номинальной настройки.'):null,
        row.issues?.length?e('details',{},e('summary',{},`Проверить параметры (${row.issues.length})`),e('ul',{},row.issues.map((x,i)=>e('li',{key:x.code||i},x.text)))):null,
        e('div',{className:'kp5-actions'},e('a',{href:row.model.url||`/modeli/${row.model.id}/`},'Характеристики модели'),
          e('button',{type:'button',disabled:row.status==='conflict'||row.status==='unavailable','aria-pressed':draft.primary?.modelId===row.model.id,
            onClick:()=>store.updateDraft(d=>core.selectPrimary(d,row.model.id,data,{quantity:d.inputs.boilerCount??1}))},draft.primary?.modelId===row.model.id?'Модель выбрана':'Выбрать модель')))))
        :e('p',{className:'kp5-empty'},'По этим фильтрам моделей не найдено. Измените параметры или отметьте производителя в составе оборудования для инженерного запроса.'),
      pages>1?e('nav',{className:'kp5-pagination','aria-label':'Страницы моделей котлов'},e('button',{type:'button',disabled:current===0,onClick:()=>setPage(current-1)},'Предыдущие'),e('span',{},`Страница ${current+1} из ${pages}`),e('button',{type:'button',disabled:current===pages-1,onClick:()=>setPage(current+1)},'Следующие')):null);
  }
  function SystemsGuidance({raw,onPatch,pumps=[]}) {
    const [draft]=store.useSharedDraft(React),g=getSystemsGuidance(raw,draft);
    return e('section',{className:'kp5-section','data-systems-guidance':'stage05'},e('h3',{},'Согласование систем и комплектации'),
      note('Подсказки связывают выбранные режимы, отметки систем и оборудование. Добавление разделов выполняется только вашим действием.'),
      g.rows.length?e('ul',{className:'kp5-issues'},g.rows.map(row=>e('li',{key:row.code},row.text))):note('Явных расхождений между отмеченными разделами и выбранной комплектацией не найдено. Полноту схемы проверяет проектировщик.'),
      g.suggested.length&&onPatch?e('div',{className:'kp5-actions'},e('button',{type:'button',onClick:()=>onPatch({systems:[...new Set([...(raw.systems||[]),...g.suggested])]})},'Добавить предлагаемые разделы в запрос')):null,
      e('details',{},e('summary',{},'Все сохранённые разделы и вопросы'),e('pre',{className:'kp5-spec-preview'},buildSystemsText(raw,draft,pumps))));
  }
  return {TechnicalFields,BoilerCandidates,SystemsGuidance,Balance};
}
