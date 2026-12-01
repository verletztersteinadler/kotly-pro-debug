import REFERENCE_PRICES from './reference-prices.js';

const MODES = { H:'H', WATER:'H', WATER_BOILER:'H', HOT_WATER:'H', P:'P', STEAM:'P', STEAM_BOILER:'P', MV:'MV', OIL:'MV', THERMAL_OIL:'MV', THERMAL_OIL_BOILER:'MV' };
const FUELS = {gas:'gas', natural_gas:'gas', 'газ':'gas', liquid:'liquid', diesel:'liquid', 'дизель':'liquid', mixed:'mixed', combined:'mixed', gas_diesel:'mixed', 'газ-дизель':'mixed'};
const TYPE_ALIASES = {water:'water_boiler', hot_water:'water_boiler', steam:'steam_boiler', thermal_oil:'thermal_oil_boiler', superheated_water:'superheated_water_boiler', air:'air_heater'};
const ALIASES = {
  'Ком узел учета газа':'gas_meter', 'ГРУ':'gas_regulation', 'Блок диспетчеризации GSM':'gsm', 'Блок диспетчеризации SCADA':'scada',
  'Нез-мый котловой контур':'independent_boiler_circuit', 'Независимый котловой контур':'independent_boiler_circuit',
  'Блок ГВС (теплооб)':'dhw_heat_exchanger', 'Блок ГВС с теплообменником':'dhw_heat_exchanger', 'Сейсмостойкое':'seismic',
  'Северное исполнение':'northern', 'ХВО обратный осмос':'reverse_osmosis', 'ПНР':'commissioning', 'СМР':'installation',
  'Проект не государственный':'project_standard', 'Проект государственный':'project_state', 'Сдача РТН':'rtn_acceptance',
  'Без модульного здания':'without_modular_building', 'Деаэратор атмосферный':'deaerator_atmospheric',
  'Деаэратор повышенного давления':'deaerator_pressure', 'ХВО (умягчение)':'water_softening', 'ХВО (деминерализация)':'demineralisation',
  'ХВО (обратный осмос)':'reverse_osmosis', 'Бак запаса конденсата':'condensate_tank', 'Станция сбора конденсата':'condensate_collection',
  'Система продувки непрерывная':'continuous_blowdown', 'Система продувки периодическая':'periodic_blowdown',
  'Охладитель отбора проб':'sample_cooler', 'Сепаратор пара':'steam_separator', 'Конденсатоотводчики':'steam_traps',
  'Экономайзер':'economizer', 'Воздухоподогреватель':'air_preheater', 'Теплообменник пар-вода':'steam_water_exchanger',
  'Теплообменник вода-вода':'water_water_exchanger', 'Бак для слива теплоносителя':'drain_tank', 'Бак слива доп.':'additional_drain_tank',
  'Насос заполнения системы':'filling_pump', 'Насос заполнения резервный':'backup_filling_pump', 'Баллоны с азотом':'nitrogen_cylinders',
  'Баллоны азот доп.':'additional_nitrogen_cylinders', 'Бак расширительный':'expansion_tank', 'Насос резервный':'reserve_pump',
  'Клапан перепуска':'bypass_valve', 'Клапан перепуска доп.':'additional_bypass_valve', 'Автоматика Siemens':'automation_upgrade',
  'Улучшенная автоматика':'automation_upgrade'
};

function normalizedLabel(value) { return String(value ?? '').replace(/\s+/g,' ').trim().replace(/^[+-]\s*/,'').trim(); }
function numeric(value) {
  if (typeof value === 'string') {
    const text=value.trim().replace(/\s/g,'').replace(',','.');
    if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
    value=Number(text);
  }
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}
function copy(value) { return JSON.parse(JSON.stringify(value)); }
function warn(result, code, message) { result.warnings.push({code,message}); }
function modeOf(value) { return MODES[String(value ?? '').toUpperCase()] || null; }
function fuelOf(value) { return FUELS[String(value ?? '').toLowerCase().trim()] || null; }
function convertCapacity(value, unit, dimension='heat') {
  const n=numeric(value); if(n===null) return null;
  const key=String(unit ?? (dimension==='heat'?'kW':'kg/h')).toLowerCase().replace(/\s/g,'');
  if(dimension==='heat') return ['kw','квт'].includes(key)?n:['mw','мвт'].includes(key)?n*1000:null;
  return ['kg/h','kg_h','кг/ч','кг/час'].includes(key)?n:['t/h','t_h','т/ч','т/час'].includes(key)?n*1000:null;
}
function isTrue(value) { return value===true || value===1 || ['yes','true','with','да'].includes(String(value).toLowerCase()); }
function nearly(a,b) { return Math.abs(a-b) < 1e-8; }

export function canonicalReferenceOptionKey(value) {
  const original=String(value ?? '').trim(); const label=normalizedLabel(value);
  const chimney=label.match(/^Труба(?: дымовая высотой)? (\d+)м$/);
  return ALIASES[label] || (chimney ? `chimney_${chimney[1]}m` : original);
}

export function referenceOptionGroup(value) {
  const key=canonicalReferenceOptionKey(value);
  if (/^chimney_\d+m$/.test(key)) return 'chimney';
  if (key==='gsm'||key==='scada') return 'dispatch';
  if (key==='project_standard'||key==='project_state') return 'project';
  return null;
}

export function toggleReferenceOption(selectedKeys, value, checked) {
  let keys=[...new Set((Array.isArray(selectedKeys)?selectedKeys:[]).map(canonicalReferenceOptionKey))];
  const key=canonicalReferenceOptionKey(value); const include=checked===undefined?!keys.includes(key):Boolean(checked);
  if (!include) return keys.filter(x=>x!==key);
  const group=referenceOptionGroup(key);
  if(group) keys=keys.filter(x=>referenceOptionGroup(x)!==group);
  if(!keys.includes(key)) keys.push(key);
  return keys;
}

function newPackageResult() {
  return {status:'not_available', baseAmount:null, amount:null, knownSubtotal:null, selectedRow:null, matchedRows:[], options:[], warnings:[], vatIncluded:null, vatRate:null, currency:'RUB', complete:false, indicative:true, indicativeTotal:null, mode:null};
}

/** A package reference is not a quotation for selected catalogue brands.
 * Capacity is total package capacity. The base is never multiplied by boiler count.
 * Unit-conflicted steam rows require an explicit rowId; automatic sizing is blocked.
 */
export function estimateReferencePackage(input={}, data=REFERENCE_PRICES) {
  const result=newPackageResult(); const mode=modeOf(input.mode ?? input.kind); result.mode=mode;
  const allRows=mode && Array.isArray(data?.plants?.[mode]) ? data.plants[mode] : [];
  if(!mode || !allRows.length) { result.status='invalid_input'; warn(result,'MODE_UNAVAILABLE','Для выбранного типа котельной нет ценовых ориентиров.'); return result; }
  let rows=[];
  if(input.rowId) {
    rows=allRows.filter(r=>r.id===String(input.rowId));
    if(!rows.length) {result.status='invalid_input';warn(result,'ROW_NOT_FOUND','Выбранный вариант прайса не найден. Выберите его повторно.');return result;}
    if(mode==='P') warn(result,'UNIT_CONFLICT_MANUAL_ROW','Выбран индекс строки прайса. Единица производительности в исходной таблице требует уточнения; эта строка не подтверждает подбор по кВт или кг/ч.');
    else warn(result,'MANUAL_REFERENCE_ROW','Стоимость рассчитана для явно выбранного варианта прайса.');
  } else {
    if(allRows.some(r=>r.unitConflict)) {result.status='unit_conflict';result.matchedRows=copy(allRows);warn(result,'UNIT_CONFLICT','Единицы паропроизводительности в прайсе противоречивы. Для просмотра цены выберите индекс строки вручную; автоматический подбор по мощности недоступен.');return result;}
    const demand=convertCapacity(input.capacity ?? input.capacityKW, input.unit ?? input.capacityUnit ?? 'kW');
    if(demand===null) {result.status='invalid_input';warn(result,'CAPACITY_REQUIRED','Укажите положительную тепловую мощность в кВт или МВт.');return result;}
    const count=numeric(input.boilerCount);
    if((input.boilerCount!==undefined && input.boilerCount!==null && input.boilerCount!=='' && count===null) || (count!==null && !Number.isInteger(count))) {result.status='invalid_input';warn(result,'BOILER_COUNT_INVALID','Количество котлов должно быть положительным целым числом.');return result;}
    let candidates=count===null ? allRows : allRows.filter(r=>r.boilers===count);
    if(!candidates.length) {warn(result,'BOILER_COUNT_UNAVAILABLE','Для указанного количества котлов нет варианта прайса.');return result;}
    const capacities=[...new Set(candidates.map(r=>r.capacityValue))].sort((a,b)=>a-b);
    const target=capacities.find(x=>x>=demand || nearly(x,demand));
    if(target===undefined) {warn(result,'CAPACITY_ABOVE_RANGE','Запрошенная мощность выше диапазона прайса. Стоимость уточняется отдельно.');return result;}
    rows=candidates.filter(r=>nearly(r.capacityValue,target));
    result.requestedCapacityKW=demand;
    if(!nearly(target,demand)) warn(result,'NEXT_CAPACITY_REFERENCE',`В прайсе нет точной строки на ${demand} кВт. Показан ближайший больший ориентир ${target} кВт; он не заменяет инженерный подбор.`);
    if(count===null && rows.length>1) {result.status='selection_required';result.matchedRows=copy(rows);warn(result,'BOILER_COUNT_REQUIRED','Для этой мощности есть варианты с разным количеством котлов. Выберите количество.');return result;}
  }
  const row=rows[0];result.matchedRows=copy(rows);result.selectedRow=copy(row);result.vatIncluded=row.vatIncluded ?? null;result.vatRate=row.vatRate ?? null;
  const fuel=fuelOf(input.fuel); const reserveText=String(input.reserveFuel===false?'':(input.reserveFuel ?? '')).toLowerCase().trim();
  const reserve=['','none','no','нет'].includes(reserveText)?null:fuelOf(input.reserveFuel);
  if(!fuel || (reserveText && !['none','no','нет'].includes(reserveText) && !reserve)) {result.status='invalid_input';warn(result,'FUEL_UNAVAILABLE','Для выбранного основного или резервного топлива нет цены.');return result;}
  let selectedFuel=fuel;
  if(reserve && reserve!==fuel) {
    if((fuel==='gas'&&reserve==='liquid')||(fuel==='liquid'&&reserve==='gas')||fuel==='mixed'||reserve==='mixed') selectedFuel='mixed';
    else {result.status='invalid_input';warn(result,'FUEL_COMBINATION_UNAVAILABLE','Сочетание основного и резервного топлива не оценено.');return result;}
  }
  result.fuel=selectedFuel;
  const base=numeric(row.fuel?.[selectedFuel]);
  if(base===null) {warn(result,'BASE_PRICE_UNAVAILABLE','Базовая цена для выбранного топлива отсутствует.');return result;}
  result.baseAmount=base;result.knownSubtotal=base;
  const keys=[...new Set((Array.isArray(input.optionKeys)?input.optionKeys:[]).map(canonicalReferenceOptionKey))];
  const groups=new Map();let blocked=false,needsConfirmation=false;
  for(const key of keys) {
    const group=referenceOptionGroup(key);
    if(group) {if(!groups.has(group))groups.set(group,[]);groups.get(group).push(key);}
  }
  const conflicts=[...groups].filter(([,v])=>v.length>1);
  const conflictingKeys=new Set(conflicts.flatMap(([,v])=>v));
  if(conflicts.length) {blocked=true;warn(result,'EXCLUSIVE_OPTIONS_CONFLICT','Выбрано несколько альтернатив одной группы. Для дымовой трубы, диспетчеризации и проекта выберите по одному варианту.');}
  for(const key of keys) {
    const opt=row.options?.find(o=>o.key===key);
    const entry={key,label:opt?.label || key,amount:null,status:'not_available'};
    if(conflictingKeys.has(key)) {entry.status='conflict';}
    else if(!opt) {blocked=true;warn(result,'OPTION_NOT_IN_ROW',`Опция «${entry.label}» не оценена для выбранного варианта.`);}
    else if(!opt.available) {blocked=true;warn(result,'OPTION_UNAVAILABLE',`Для опции «${entry.label}» в этой строке указан прочерк. Он не означает нулевую цену.`);}
    else if(opt.kind==='percent') {entry.status='needs_confirmation';entry.rate=opt.rate;needsConfirmation=true;blocked=true;warn(result,'PERCENT_BASE_UNCONFIRMED',`Для опции «${entry.label}» указано ${Math.round(opt.rate*100)}%, но база начисления не подтверждена. Доплата не включена.`);}
    else if(opt.kind==='amount'&&typeof opt.amount_rub==='number'&&Number.isFinite(opt.amount_rub)) {entry.amount=opt.amount_rub;entry.status='priced';result.knownSubtotal+=opt.amount_rub;}
    else {blocked=true;warn(result,'OPTION_PRICE_UNAVAILABLE',`Числовая доплата для опции «${entry.label}» не подтверждена.`);}
    result.options.push(entry);
  }
  const independent=['independent','exchanger','heat_exchanger','independent_circuit','независимая','независимый'].includes(String(input.hydraulic ?? '').toLowerCase());
  if(independent && !keys.includes('independent_boiler_circuit') && !keys.includes('water_water_exchanger')) {blocked=true;warn(result,'INDEPENDENT_CIRCUIT_UNPRICED','Указан независимый контур. Его стоимость не включена автоматически: выберите соответствующую опцию или уточните комплектацию.');}
  if(isTrue(input.dhw) && !keys.includes('dhw_heat_exchanger')) {blocked=true;warn(result,'DHW_UNPRICED','Указано ГВС. Стоимость блока ГВС не включена автоматически: выберите соответствующую опцию или уточните комплектацию.');}
  if(numeric(input.reserveCount ?? input.reserveBoilers)!==null) {blocked=true;warn(result,'RESERVE_CONFIGURATION_UNCONFIRMED','Указаны резервные котлы. Табличная суммарная мощность не подтверждает покрытие нагрузки рабочими котлами по схеме N+1. Показана известная табличная часть; состав и стоимость с резервом требуют отдельного пересчёта.');}
  if(['open','closed'].includes(String(input.circuit ?? '').toLowerCase())) warn(result,'CIRCUIT_IS_INPUT','Открытая/закрытая система учтена как исходное требование. Отдельных цен по этому признаку в прайсе нет; независимый котловой контур выбирается отдельно.');
  if(result.knownSubtotal<=0) {blocked=true;warn(result,'NON_POSITIVE_SUBTOTAL','Сумма выбранных строк не даёт положительной стоимости. Проверьте комплектацию.');}
  if(result.vatIncluded===null) warn(result,'VAT_NOT_STATED','Условия НДС для этого ориентира не указаны.');
  warn(result,'REFERENCE_ONLY','Ориентировочная стоимость типовой комплектации. Цена конкретного оборудования и окончательный состав уточняются.');
  result.complete=!blocked;result.amount=blocked?null:Math.round(result.knownSubtotal);result.knownSubtotal=Math.round(result.knownSubtotal);
  result.indicativeTotal=result.amount;
  result.status=needsConfirmation?'needs_confirmation':blocked?'incomplete':'estimated';
  return result;
}

/** Generic benchmark only. No manufacturer/model attribution and no default qty multiplication. */
export function estimateReferenceBoiler(input={}, data=REFERENCE_PRICES) {
  const result={status:'not_available', min:null, max:null, rows:[], warnings:[], currency:'RUB', vatIncluded:null, vatRate:null, complete:false, indicative:true, indicativeTotal:null};
  const type=TYPE_ALIASES[String(input.type ?? '')] || String(input.type ?? '');
  const typed=(data?.equipment || []).filter(r=>r.type===type);
  if(!typed.length) {result.status='invalid_input';warn(result,'TYPE_UNAVAILABLE','Для выбранного типа оборудования нет ценовых ориентиров.');return result;}
  const steam=type==='steam_boiler';
  const value=steam ? (input.steamKgH ?? input.capacity) : (input.capacityKW ?? input.capacity);
  const unit=input.unit ?? input.capacityUnit ?? (steam?'kg/h':'kW'); const capacity=convertCapacity(value,unit,steam?'steam':'heat');
  if(capacity===null) {result.status='invalid_input';warn(result,'CAPACITY_REQUIRED',steam?'Укажите паропроизводительность в кг/ч или т/ч.':'Укажите тепловую мощность в кВт или МВт.');return result;}
  const field=steam?'steamKgH':'capacityKW';
  const rows=typed.filter(r=>numeric(r[field])!==null && nearly(r[field],capacity) && numeric(r.priceRub)!==null);
  if(!rows.length) {warn(result,'EXACT_CAPACITY_UNAVAILABLE','Для этой мощности нет точной ценовой строки. Цена соседней мощности не подставляется.');return result;}
  result.rows=copy(rows);result.min=Math.min(...rows.map(r=>r.priceRub));result.max=Math.max(...rows.map(r=>r.priceRub));result.complete=true;result.status='estimated';
  result.indicativeTotal=result.min===result.max?result.min:null;
  result.capacity=capacity;result.unit=steam?'kg/h':'kW';result.type=type;
  warn(result,'GENERIC_EQUIPMENT_REFERENCE','Общий ценовой ориентир по типу и мощности; варианты могут различаться исполнением. Это не цена конкретной марки или модели.');
  warn(result,'VAT_NOT_STATED','Условия НДС для этого ориентира не указаны.');
  return result;
}

export { REFERENCE_PRICES };
