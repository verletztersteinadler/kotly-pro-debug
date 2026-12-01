import REFERENCE_PRICES from './reference-prices.js';
import {estimateReferencePackage,estimateReferenceBoiler,canonicalReferenceOptionKey,referenceOptionGroup,toggleReferenceOption} from './reference-pricing.js';

const ru=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
export const referenceMoney=(v,currency='RUB')=>v==null?'Стоимость уточняется':ru.format(v)+(currency==='RUB'?' ₽':' '+currency);
export const referenceNumber=v=>v==null?'—':ru.format(v);
export const referenceMode=kind=>({water:'H',oil:'MV','thermal-oil':'MV',steam:'P',H:'H',MV:'MV',P:'P'}[kind]||null);
export const referenceVat=row=>row?.vatIncluded===true?'НДС включён; ставка в таблице не указана.':row?.vatIncluded===false?'Без НДС.':'Условия НДС уточняются.';
export const referenceRowLabel=row=>row?(row.unitConflict?'Индекс '+referenceNumber(row.capacityValue)+'; единица уточняется':referenceNumber(row.capacityValue)+' кВт')+' · '+row.boilers+' '+(row.boilers===1?'котёл':row.boilers<5?'котла':'котлов'):'';
export const referenceInput=draft=>({mode:draft?.inputs?.kind,capacity:draft?.inputs?.loadValue,capacityUnit:draft?.inputs?.loadUnit,
  fuel:draft?.inputs?.fuel,reserveFuel:draft?.inputs?.reserveFuel,boilerCount:draft?.inputs?.boilerCount,reserveCount:draft?.inputs?.reserveBoilers,
  circuit:draft?.inputs?.circuit,hydraulic:draft?.inputs?.hydraulic,dhw:draft?.inputs?.dhw,
  rowId:draft?.referencePricing?.packageRowId,optionKeys:draft?.priceOptions||[]});
export function referenceForDraft(draft){return estimateReferencePackage(referenceInput(draft),REFERENCE_PRICES);}

export function equipmentReferenceForDraft(draft,catalogue){
  const row=catalogue.models.find(m=>m.id===draft?.primary?.modelId);
  if(!row||row.recordType==='series')return null;
  const series=catalogue.seriesRegistry.find(g=>g.slug===row.slug)?.series.find(s=>s.id===row.seriesId);
  const category=String(series?.categoryId||row.category||'').toLowerCase();
  if(!/steam|пар|water|вод|hw115|hw170|перегрет|oil|масл|air|воздух/.test(category))return null;
  const type=/air|воздух/.test(category)?'air_heater':/steam|пар/.test(category)?'steam_boiler':/hw170|перегрет/.test(category)?'superheated_water_boiler':/oil|масл/.test(category)?'thermal_oil_boiler':'water_boiler';
  return estimateReferenceBoiler({type,capacity:type==='steam_boiler'?row.steam:row.power,capacityUnit:type==='steam_boiler'?'kg/h':'kW'},REFERENCE_PRICES);
}

export function buildReferenceText(draft){
  const result=referenceForDraft(draft);
  const lines=['ОРИЕНТИРОВОЧНАЯ СТОИМОСТЬ КОТЕЛЬНОЙ'];
  if(result.selectedRow)lines.push('Табличный вариант: '+referenceRowLabel(result.selectedRow)+'.');
  if(result.baseAmount!=null)lines.push('Базовая комплектация: '+referenceMoney(result.baseAmount)+'.');
  for(const opt of result.options||[])lines.push('- '+(opt.label||opt.key)+': '+referenceMoney(opt.amount)+'.');
  if(result.indicativeTotal!=null)lines.push('Ориентировочная сумма основы и выбранных опций: '+referenceMoney(result.indicativeTotal)+'.');
  else if(result.knownSubtotal!=null)lines.push('Известная часть расчёта: '+referenceMoney(result.knownSubtotal)+'; не все выбранные условия оценены.');
  else lines.push('Стоимость определяется после уточнения вводных.');
  lines.push(referenceVat(result.selectedRow));
  lines.push(...(result.warnings||[]).map(w=>w.message));
  lines.push('Ориентир относится к типовой комплектации и не является ценой конкретной марки. Стоимость выбранных моделей не прибавляется к типовой котельной.');
  return lines.join('\n');
}

export function createReferenceUI({React,h,core,catalogue,store,formatMoney=referenceMoney,formatVat=(mode,rate)=>mode==='included'?'НДС включён'+(rate!=null?' '+rate+'%':''):mode==='excluded'?'Без НДС':'Условия НДС уточняются'}){
  const e=h;
  const update=mutator=>store.updateDraft(current=>core.normalizeDraft(mutator(current),catalogue));
  function ReferenceCostSummary({draft,selection}){
    const result=referenceForDraft(draft),equipment=equipmentReferenceForDraft(draft,catalogue);
    const total=result.indicativeTotal;
    const priced=result.options?.filter(o=>o.amount!=null)||[];
    return e('section',{className:'kp4-price kp7-reference','aria-label':'Ориентировочная стоимость'},
      e('h3',{},'Ориентировочная стоимость котельной'),
      e('strong',{className:'kp4-price-main'},total!=null?referenceMoney(total):result.knownSubtotal!=null?'Известная часть: '+referenceMoney(result.knownSubtotal):'Задайте параметры для расчёта'),
      e('p',{className:'kp4-note'},'Ценовой ориентир по типовой комплектации. Окончательная стоимость зависит от оборудования, схемы и объёма поставки.'),
      result.selectedRow?e('p',{},'В расчёте: '+referenceRowLabel(result.selectedRow)+'. '+referenceVat(result.selectedRow)):null,
      result.baseAmount!=null?e('div',{className:'kp7-cost-breakdown'},
        e('p',{},'Базовая комплектация: ',e('strong',{},referenceMoney(result.baseAmount))),
        priced.length?e('ul',{},priced.map(opt=>e('li',{key:opt.key},opt.label||opt.key,': ',referenceMoney(opt.amount)))):null):null,
      result.warnings?.length?e('ul',{className:'kp7-price-notes'},result.warnings.map((w,i)=>e('li',{key:w.code+'-'+i},w.message))):null,
      equipment?.min!=null||equipment?.minPrice!=null?e('aside',{className:'kp7-equipment-reference'},
        e('h4',{},'Ориентир для отдельного котла'),
        e('p',{},referenceMoney(equipment.min??equipment.minPrice),((equipment.max??equipment.maxPrice)!==(equipment.min??equipment.minPrice))?' — '+referenceMoney(equipment.max??equipment.maxPrice):''),
        e('p',{className:'kp4-small'},'Диапазон для такого типа и мощности по вариантам исполнения. Цена выбранной марки уточняется. Эта сумма уже не прибавляется к ориентиру котельной.')):null,
      selection?.items?.length?e('section',{className:'kp7-confirmed-prices'},
        e('h4',{},'Подтверждённые цены выбранного оборудования'),
        e('p',{},selection.complete?'Сумма выбранных моделей: '+formatMoney(selection.total,selection.currency)+'. '+formatVat(selection.vatMode,selection.vatRate)+'.':'Полная стоимость выбранных моделей — после уточнения'),
        e('p',{className:'kp4-small'},'Дата расчёта: '+selection.asOf),
        selection.knownSubtotals?.length>1?e('ul',{},selection.knownSubtotals.map((g,k)=>e('li',{key:k},formatMoney(g.amount,g.currency)+'. '+formatVat(g.vatMode,g.vatRate)))):null,
        selection.knownSubtotal!=null?e('p',{},'Известная часть: ',e('strong',{},formatMoney(selection.knownSubtotal,selection.currency)),'. '+formatVat(selection.vatMode,selection.vatRate)+'.'):null,
        selection.warnings?.length?e('ul',{},selection.warnings.map((w,k)=>e('li',{key:w.code+'-'+k},w.message))):null):null,
      e('p',{className:'kp4-small'},'Цены конкретных моделей и ориентир типовой котельной учитываются отдельно, чтобы не посчитать одно оборудование дважды.'));
  }
  function PriceOptions({draft,readOnly=false}){
    const mode=referenceMode(draft?.inputs?.kind),rows=REFERENCE_PRICES.plants[mode]||[],result=referenceForDraft(draft);
    const keys=[...new Set((draft.priceOptions||[]).map(canonicalReferenceOptionKey))];
    const union=new Map(rows.flatMap(r=>r.options).map(o=>[o.key,o]));
    const applicable=new Map((result.selectedRow?.options||[]).map(o=>[o.key,o]));
    const priced=new Map((result.options||[]).map(o=>[o.key,o]));
    const opts=[...union.values()].map(o=>({...o,...(applicable.get(o.key)||{}),hasRow:applicable.has(o.key)}));
    const groups=[['dispatch','Диспетчеризация'],['chimney','Высота дымовой трубы'],['project','Проектные работы']];
    const cost=opt=>!opt.hasRow?'Цена после выбора мощности и комплектации':opt.kind==='percent'?'+'+referenceNumber(opt.rate*100)+'%; база начисления уточняется':opt.kind==='amount'?referenceMoney(opt.amount_rub):'Цена уточняется';
    const change=(key,checked)=>update(d=>({...d,priceOptions:toggleReferenceOption(d.priceOptions,key,checked)}));
    const rowChoice=e('label',{className:'kp4-field'},e('span',{},mode==='P'?'Вариант паровой котельной из таблицы':'Табличный вариант'),
      e('select',{'aria-label':'Табличный вариант котельной',value:draft.referencePricing?.packageRowId||'',onChange:event=>update(d=>({...d,referencePricing:{packageRowId:event.target.value||null}}))},
        e('option',{value:''},mode==='P'?'Выберите строку; единицу производительности нужно уточнить':'Автоматически по нагрузке и количеству котлов'),
        rows.map(row=>e('option',{key:row.id,value:row.id},referenceRowLabel(row)))));
    const selected=e('section',{className:'kp5-option-summary'},e('h4',{},'Выбранные опции'),
      keys.length?e('ul',{className:'kp5-selected-options'},keys.map(key=>{const opt=priced.get(key)||union.get(key)||{key,label:key};return e('li',{key,className:'kp5-selected-option'},
        e('div',{},e('strong',{},opt.label||key),e('span',{className:'kp5-option-amount'},referenceMoney(priced.get(key)?.amount))),
        !readOnly?e('button',{type:'button',className:'kp4-text-button',onClick:()=>change(key,false),'aria-label':'Удалить опцию '+(opt.label||key)},'Удалить'):null);})):e('p',{className:'kp4-note'},'Дополнительные опции не выбраны.'));
    return e('section',{className:'kp5-price-options','aria-label':'Ценовые опции котельной'},
      e('h3',{},'Комплектация и ориентировочные цены'),
      e('p',{className:'kp4-note'},'Выберите состав поставки. Стоимость берётся для соответствующей мощности, количества котлов и топлива.'),
      !readOnly?rowChoice:null,
      mode==='P'?e('p',{className:'kp4-note'},'В исходной таблице паровых котельных расходятся единицы производительности. Строку можно выбрать вручную по индексу; автоматическое сопоставление с кг/ч и кВт отключено до уточнения.'):null,
      mode==='H'?e('p',{className:'kp4-small'},'Открытая/закрытая система задаётся в требованиях. Независимый котловой контур и блок ГВС — отдельные оплачиваемые опции; их выбор не подменяет гидравлическую схему.'):null,
      !readOnly?e('div',{className:'kp5-option-controls'},
        e('div',{className:'kp4-inputs'},groups.map(([group,label])=>{
          const options=opts.filter(o=>referenceOptionGroup(o.key)===group);
          if(!options.length)return null;
          const chosen=keys.filter(k=>referenceOptionGroup(k)===group);
          return e('label',{className:'kp4-field',key:group},e('span',{},label),
            e('select',{'aria-label':label,value:chosen.length>1?'__conflict__':chosen[0]||'',onChange:event=>update(d=>({...d,priceOptions:toggleReferenceOption((d.priceOptions||[]).filter(k=>referenceOptionGroup(canonicalReferenceOptionKey(k))!==group),event.target.value,!!event.target.value)}))},
              e('option',{value:''},'Не выбрано'),chosen.length>1?e('option',{value:'__conflict__',disabled:true},'Выбрано несколько вариантов — уточните'):null,
              options.map(o=>e('option',{key:o.key,value:o.key},o.label+' — '+cost(o)))));
        })),
        e('fieldset',{className:'kp5-option-list'},e('legend',{},'Дополнительное оборудование и работы'),
          opts.filter(o=>!referenceOptionGroup(o.key)).map(opt=>e('label',{key:opt.key,className:'kp5-option-row'},
            e('input',{type:'checkbox',checked:keys.includes(opt.key),onChange:event=>change(opt.key,event.target.checked)}),
            e('span',{},e('strong',{},opt.label),e('span',{className:'kp5-option-amount'},cost(opt))))))):null,
      selected);
  }
  return {ReferenceCostSummary,PriceOptions};
}
