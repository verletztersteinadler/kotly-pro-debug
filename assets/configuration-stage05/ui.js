import * as core from './configuration.js';
import {estimatePackage,priceSelection} from './pricing.js';
import {evaluateBoilerCandidate,capacityBalance,buildSelectionText} from './selection.js';
import {createPriceOptionsUI,buildPriceOptionsText,analyzePriceOptions} from './price-options-ui.js';
import legacyPrices from './legacy-price-data.js';
import itemPrices from './item-prices.js';
import {catalogue,getDraft,updateDraft,clearDraft,useSharedDraft,useStorageState} from './store.js';

const ru=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const n=value=>value==null?'уточнить':ru.format(value);
const money=(value,currency='RUB')=>value==null?'Стоимость уточняется':ru.format(value)+(currency==='RUB'?' ₽':' '+currency);
const txt=value=>value==null?'':String(value);
const PRIMARY_SLOTS=['burner','pump','expansion','heat-exchanger'];
const FUEL_LABELS=Object.fromEntries(catalogue.fuels.map(f=>[f.id,f.title]));
const TYPE_LABELS={model:'Конкретная модель',series:'Серия; типоразмер уточнить',manufacturer:'Предпочтение по производителю'};
const today=()=>new Date().toISOString().slice(0,10);
const vatLabel=(mode,rate)=>mode==='included'?'НДС включён'+(rate!=null?' ('+n(rate)+'%)':''):mode==='excluded'?'Без НДС'+(rate!=null?'; ставка '+n(rate)+'%':''):mode==='not_applicable'?'НДС не применяется':'Условия НДС не подтверждены';
const priceSource=row=>{
  if(row?.status!=='priced')return '';
  return [row.source?.label,row.source?.reference,row.validFrom&&row.validUntil?'Период действия: '+row.validFrom+' — '+row.validUntil:''].filter(Boolean).join('. ');
};
export function priceForDraft(draft) {
  const d=core.normalizeDraft(draft,catalogue);
  const rows=core.getSelectionRows(d,catalogue);
  return {
    package:estimatePackage({mode:d.inputs.kind,capacity:d.inputs.loadValue,capacityUnit:d.inputs.loadUnit,
      fuel:d.inputs.fuel,reserveFuel:d.inputs.reserveFuel,boilerCount:d.inputs.boilerCount,reserveCount:d.inputs.reserveBoilers,optionKeys:d.priceOptions},legacyPrices),
    selection:priceSelection(rows.map(r=>({id:r.slot,modelId:r.selectionType==='model'?r.modelId:null,quantity:r.quantity})),itemPrices,{asOf:today()}),
    rows
  };
}
export function composeSpecification(wizardText='',draft=getDraft()) {
  const price=priceForDraft(draft);
  const p=price.package,s=price.selection;
  const lines=[core.buildRequestText(draft,catalogue),'',buildSelectionText(draft,catalogue),'','СТОИМОСТЬ ВЫБРАННОГО ОБОРУДОВАНИЯ',
    s.complete?'Сумма выбранных позиций по подтверждённым прайсам: '+money(s.total,s.currency)+'. '+vatLabel(s.vatMode,s.vatRate)+'.':'Единый итог выбранного оборудования не определён. Необходимо уточнить цены и условия расчёта.'];
  if(s.items.length)lines.push('Дата расчёта: '+s.asOf+'.');
  lines.push(...s.warnings.map(w=>w.message));
  for(const group of s.knownSubtotals)lines.push('Согласованная группа цен: '+money(group.amount,group.currency)+'. '+vatLabel(group.vatMode,group.vatRate)+'.');
  if(s.knownSubtotal!=null)lines.push('Известная часть стоимости: '+money(s.knownSubtotal,s.currency)+'. '+vatLabel(s.vatMode,s.vatRate)+'.');
  for(const row of s.items||[]) {
    const label=price.rows.find(r=>r.slot===row.id)?.name||row.id;
    lines.push(label+': '+(row.status==='priced'?money(row.lineTotal,row.currency)+'. '+vatLabel(row.vatMode,row.vatRate)+'. '+priceSource(row):'цена по запросу')+'.');
  }
  lines.push('','ОРИЕНТИР ПО ТАБЛИЦЕ КОТЕЛЬНЫХ');
  if(p.amount!=null)lines.push(money(p.amount)+'; табличная нагрузка '+n(p.selectedCapacity)+' кВт; стандартное число котлов '+n(p.standardBoilerCount)+'.');
  else lines.push('Для этих исходных данных числовой ориентир не определён.');
  lines.push(...p.warnings.map(w=>w.message));
  lines.push('',buildPriceOptionsText(draft,legacyPrices));
  if(wizardText.trim())lines.push('','РАСШИРЕННЫЕ ИСХОДНЫЕ ДАННЫЕ КОНСТРУКТОРА',wizardText.trim());
  return lines.join('\n');
}
function downloadText(text) {
  const blob=new Blob([text],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='KOTLY_PRO_KOMPLEKTATSIYA.txt';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function createConfiguratorUI({React,h,data=catalogue}) {
  const e=h,cat=data;
  const {PriceOptions}=createPriceOptionsUI({React,h,core,catalogue:cat,store:{updateDraft},legacyPrices});
  const field=(label,control,help)=>e('label',{className:'kp4-field'},e('span',{},label),control,help?e('small',{},help):null);
  const option=(value,label)=>e('option',{value,key:txt(value)},label);
  const button=(label,onClick,props={})=>e('button',{type:'button',onClick,...props},label);
  const select=(label,value,onChange,options,props={})=>e('select',{'aria-label':label,value:value??'',onChange:event=>onChange(event.target.value),...props},options);
  function DecimalInput({label,value,onValue,extra={}}) {
    const [raw,setRaw]=React.useState(txt(value));
    const focused=React.useRef(false);
    React.useEffect(()=>{if(!focused.current)setRaw(txt(value));},[value]);
    return e('input',{'aria-label':label,type:'text',inputMode:'decimal',...extra,value:raw,
      onFocus:()=>{focused.current=true;},
      onChange:event=>{setRaw(event.target.value);onValue(event.target.value);},
      onBlur:()=>{focused.current=false;setRaw(txt(value));}});
  }
  const input=(label,value,onChange,props={})=>e(DecimalInput,{label,value,onValue:onChange,extra:props});
  const note=(text,level='note')=>e('p',{className:'kp4-'+level},text);
  const safeAct=(fn,setError)=>{try{fn();setError?.('');}catch(error){setError?.(error.message||'Проверьте выбранные параметры.');}};

  function PriceSummary({draft}) {
    const result=priceForDraft(draft),p=result.package,s=result.selection,options=analyzePriceOptions(draft,legacyPrices);
    return e('section',{className:'kp4-price','aria-label':'Стоимость комплектации'},
      e('h3',{},'Стоимость комплектации'),
      e('strong',{className:'kp4-price-main'},s.complete?'Сумма выбранных моделей: '+money(s.total,s.currency):'Полная стоимость — после уточнения'),
      note(s.complete?'Сумма выбранных позиций по подтверждённым прайсам. '+vatLabel(s.vatMode,s.vatRate)+'.':'Единый итог пока не определён: проверьте наличие цен и условия расчёта.'),
      s.items.length?e('p',{className:'kp4-small'},'Дата расчёта: '+s.asOf):null,
      s.warnings.length?e('ul',{},s.warnings.map((w,k)=>e('li',{key:w.code+'-'+k},w.message))):null,
      s.knownSubtotals.length>1?e('ul',{},s.knownSubtotals.map((g,k)=>e('li',{key:k},money(g.amount,g.currency)+'. '+vatLabel(g.vatMode,g.vatRate)))):null,
      s.knownSubtotal!=null?e('p',{},'Известная часть: ',e('strong',{},money(s.knownSubtotal,s.currency)),'. '+vatLabel(s.vatMode,s.vatRate)+'.'):null,
      e('details',{className:'kp4-table-estimate',open:p.amount!=null},
        e('summary',{},'Предварительный ориентир по таблице котельных'),
        p.amount!=null?e('p',{className:'kp4-reference-price'},money(p.amount)):note('Для этих исходных данных ориентир не определён.'),
        p.amount!=null?e('p',{},'Ближайшая табличная комплектация: '+n(p.selectedCapacity)+' кВт, котлов '+n(p.standardBoilerCount)+'. Ваша нагрузка: '+n(p.requestedCapacity)+' кВт.'):null,
        draft.priceOptions?.length?e('div',{},
          e('p',{},'Выбрано опций: '+draft.priceOptions.length+'. '+(options.knownOptionsSubtotal!=null?'Известная стоимость опций: '+money(options.knownOptionsSubtotal)+'.':'Стоимость выбранных опций уточняется.')),
          options.knownPackageWithOptions!=null?e('p',{},'Табличная база и известные опции: ',e('strong',{},money(options.knownPackageWithOptions)),'. Не является итоговой ценой выбранных моделей.'):null):null,
        e('ul',{},p.warnings.map((w,i)=>e('li',{key:w.code+'-'+i},w.message)))),
      e('p',{className:'kp4-small'},'Расчёт относится к текущим вводным. Ориентир по таблице не подменяет сумму выбранных моделей.'));
  }

  function SelectionSummary({draft,editable=true}) {
    const a=core.assessSelection(draft,cat);
    return e('section',{className:'kp4-specification','aria-label':'Выбранное оборудование'},
      e('h3',{},'Выбранное оборудование'),
      a.rows.length?e('div',{className:'kp4-table-wrap'},e('table',{className:'kp4-table'},
        e('thead',{},e('tr',{},['Позиция','Оборудование','Количество','Стоимость'].map(t=>e('th',{key:t,scope:'col'},t)))),
        e('tbody',{},a.rows.map(row=>e('tr',{key:row.slot},
          e('th',{scope:'row'},row.label),
          e('td',{},e('a',{href:row.url},row.name),e('small',{},TYPE_LABELS[row.selectionType]),
            editable?button('Убрать',()=>updateDraft(d=>row.slot==='boiler'?core.removePrimary(d,cat):core.removeComponent(d,row.slot,cat)),{className:'kp4-text-button','aria-label':'Убрать позицию: '+row.label}):null),
          e('td',{},n(row.quantity)+' шт.'),
          e('td',{},(()=>{const p=priceForDraft(draft).selection.items.find(x=>x.id===row.slot);return p?.status==='priced'?e('span',{},money(p.lineTotal,p.currency),e('small',{},vatLabel(p.vatMode,p.vatRate)),e('small',{},priceSource(p))):'По запросу';})())
        ))))):note('Добавьте котёл и нужные компоненты. Можно указать производителя, оставив выбор модели инженеру.'),
      draft.sourceRequests?.length?e('div',{},e('h4',{},'Карточки для отдельного вопроса'),
        draft.sourceRequests.map(id=>{const m=core.getModelContext(id,cat)?.model;return m?e('p',{key:id},e('a',{href:m.url},m.model),' — вне комплектации',
          editable?button('Убрать',()=>updateDraft(d=>core.removeSourceRequest(d,id,cat)),{className:'kp4-text-button','aria-label':'Убрать вопрос '+m.model}):null):null;})):null);
  }

  function Checks({draft}) {
    const a=core.assessSelection(draft,cat);
    const selected=draft.primary?.modelId?evaluateBoilerCandidate(draft.primary.modelId,draft,cat):null;
    const balance=capacityBalance(draft,cat);
    const issues=[...new Map([...a.issues,...(selected?.issues||[]),...(balance?.issues||[])].map(i=>[i.text,i])).values()];
    const important=issues.filter(i=>['error','missing'].includes(i.level));
    const conflict=a.status==='conflict'||selected?.status==='conflict';
    return e('section',{className:'kp4-checks','aria-label':'Проверка комплектации'},
      e('h3',{},conflict?'Есть противоречия для проверки':'Что нужно уточнить'),
      important.length?e('ul',{className:conflict?'kp4-errors':''},important.map((i,k)=>e('li',{key:i.code+'-'+k},i.text))):null,
      e('details',{},e('summary',{},'Инженерные условия и ограничения'),
        e('ul',{},issues.filter(i=>!['error','missing'].includes(i.level)).map((i,k)=>e('li',{key:i.code+'-'+k},i.text)))),
      note('Совместимость подтверждается по паспортам и расчётам. Вы можете отправить подбор с вопросами — они войдут в техническое задание.'));
  }

  function ComponentChoice({slot,draft}) {
    const chosen=draft.components[slot.id],makers=core.getManufacturerChoices(cat,slot.id);
    const models=chosen?core.getModelChoices(cat,slot.id,chosen.manufacturerSlug):[];
    const [error,setError]=React.useState('');
    const set=(selection)=>safeAct(()=>updateDraft(d=>core.setComponent(d,slot.id,selection,cat)),setError);
    return e('fieldset',{className:'kp4-component'},
      e('legend',{},slot.label),
      field('Производитель',select('Производитель: '+slot.label,chosen?.manufacturerSlug||'',slug=>{
        if(!slug){updateDraft(d=>core.removeComponent(d,slot.id,cat));return;}
        set({manufacturerSlug:slug,quantity:chosen?.quantity??1});
      },[option('','Не выбран'),...makers.map(b=>option(b.slug,b.title+' · '+b.place))])),
      chosen?field('Модель или серия',select('Модель: '+slot.label,chosen.modelId||'',id=>set({manufacturerSlug:chosen.manufacturerSlug,modelId:id||null,quantity:chosen.quantity}),
        [option('','Уточнить модель у инженера'),...models.map(m=>option(m.id,m.model+(m.recordType==='series'?' — серия':'')))]),
        models.length?'Выберите опубликованный типоразмер либо сохраните предпочтение по марке.':'Модели ещё не перенесены. В заявку попадёт выбранный производитель.'):null,
      chosen?field('Количество',input('Количество: '+slot.label,chosen.quantity,value=>set({...chosen,quantity:value}),{inputMode:'numeric'})):null,
      error?note(error,'error'):null);
  }

  function PrimaryChoice({draft}) {
    const current=draft.primary,ctx=current?.modelId?core.getModelContext(current.modelId,cat):null;
    const maker=current?.manufacturerSlug||ctx?.model.slug||'';
    const makers=core.getManufacturerChoices(cat,'boiler');
    const models=maker?core.getModelChoices(cat,'boiler',maker,{kind:draft.inputs.kind}):[];
    const retainedMismatch=ctx&&!models.some(m=>m.id===ctx.model.id)?ctx.model:null;
    if(retainedMismatch)models.unshift(retainedMismatch);
    const [error,setError]=React.useState('');
    return e('fieldset',{className:'kp4-component kp4-primary'},
      e('legend',{},'Котёл'),
      field('Производитель котла',select('Производитель: Котёл',maker,slug=>{
        if(!slug){updateDraft(d=>core.removePrimary(d,cat));return;}
        safeAct(()=>updateDraft(d=>core.selectPrimaryManufacturer(d,slug,cat,{quantity:d.inputs.boilerCount})),setError);
      },[option('','Не выбран'),...makers.map(b=>option(b.slug,b.title+' · '+b.place))])),
      maker?field('Модель котла',select('Модель: Котёл',current?.modelId||'',id=>safeAct(()=>updateDraft(d=>id?core.selectPrimary(d,id,cat,{quantity:d.inputs.boilerCount}):core.selectPrimaryManufacturer(d,maker,cat,{quantity:d.inputs.boilerCount})),setError),
        [option('','Уточнить модель у инженера'),...models.map(m=>option(m.id,m.model+(m.recordType==='series'?' — серия':'')+(retainedMismatch?.id===m.id?' — другое назначение, проверьте':'')))]),
        models.length?'Показаны модели и серии выбранного назначения.':'Для выбранного назначения нет перенесённых моделей. Предпочтение по производителю сохранится.'):null,
      error?note(error,'error'):null);
  }

  function SharedInputs({draft,compact=false}) {
    const change=patch=>updateDraft(d=>core.updateInputs(d,patch,cat)),i=draft.inputs;
    const changeLoadUnit=unit=>updateDraft(d=>{
      const current=core.normalizeLoad(d.inputs.loadValue,d.inputs.loadUnit,d.inputs.kind);
      const target=core.normalizeLoad(1,unit,d.inputs.kind);
      return core.updateInputs(d,{loadUnit:unit,loadValue:current.normalizedValue!=null&&target.valid?current.normalizedValue/target.normalizedValue:null},cat);
    });
    return e('div',{className:'kp4-inputs'},
      compact?null:field('Тип котельной',select('Тип общей конфигурации',i.kind,v=>change({kind:v}),[option('water','Водогрейная'),option('steam','Паровая'),option('oil','Термомасляная')])),
      compact?null:field(i.kind==='steam'?'Паропроизводительность объекта':'Расчётная нагрузка объекта',
        e('span',{className:'kp4-inline'},input('Нагрузка общей конфигурации',i.loadValue,v=>change({loadValue:v})),
          select('Единица нагрузки общей конфигурации',i.loadUnit,changeLoadUnit,
            (i.kind==='steam'?[['kg/h','кг/ч'],['t/h','т/ч'],['kg/s','кг/с']]:[['kW','кВт'],['MW','МВт']]).map(([v,l])=>option(v,l)))),
        'Задайте потребность объекта; она не подставляется из маркировки котла.'),
      field('Основное топливо',select('Топливо комплектации',i.fuel,v=>change({fuel:v}),[option('','Выберите топливо'),...cat.fuels.map(f=>option(f.id,f.title))])),
      field('Резервное топливо',select('Резервное топливо комплектации',i.reserveFuel,v=>change({reserveFuel:v}),[option('','Не задано'),...cat.fuels.map(f=>option(f.id,f.title))])),
      field('Всего котлов',input('Количество котлов в комплектации',i.boilerCount,v=>change({boilerCount:v}),{inputMode:'numeric'})),
      field('Из них резервных',input('Резервных котлов в комплектации',i.reserveBoilers,v=>change({reserveBoilers:v}),{inputMode:'numeric'})));
  }

  function CardEngineeringInputs({draft}) {
    const i=draft.inputs,change=patch=>updateDraft(d=>core.updateInputs(d,patch,cat));
    return e('details',{className:'kp4-more-components'},e('summary',{},'Условия работы и теплоноситель'),
      e('div',{className:'kp4-inputs'},
        field('Теплоноситель',select('Теплоноситель комплектации',i.medium,v=>change({medium:v}),[
          option('unspecified','Уточнить'),option('water','Вода'),option('water-glycol','Водный раствор гликоля'),option('steam','Пар'),option('thermal-oil','Термомасло')])),
        i.medium==='water-glycol'?field('Доля гликоля, %',input('Доля гликоля в комплектации',i.glycolPercent,v=>change({glycolPercent:v}))):null,
        field('Рабочее давление, бар',input('Рабочее давление комплектации',i.pressureBar,v=>change({pressureBar:v}))),
        field('Отсчёт давления',select('Отсчёт давления комплектации',i.pressureReference,v=>change({pressureReference:v}),[
          option('unspecified','Уточнить'),option('gauge','Избыточное'),option('absolute','Абсолютное')])),
        field(i.kind==='steam'?'Температура пара, °C':'Температура подачи, °C',input('Температура подачи комплектации',i.supplyC,v=>change({supplyC:v}))),
        i.kind!=='steam'?field('Температура обратной линии, °C',input('Температура обратной линии комплектации',i.returnC,v=>change({returnC:v}))):null,
        i.kind==='steam'?field('Состояние пара',select('Состояние пара комплектации',i.steamCondition,v=>change({steamCondition:v}),[
          option('unspecified','Уточнить'),option('saturated','Насыщенный'),option('superheated','Перегретый')])):null),
      note('Задайте рабочие условия объекта. Возможность работы выбранной модели с этой средой и режимом проверяется по паспорту.'));
  }

  function SpecificationForm({specification='',context={}}) {
    const [draft]=useSharedDraft(React);
    const [values,setValues]=React.useState({name:'',phone:'',email:'',comment:'',website:'',consent:false});
    const [errors,setErrors]=React.useState({});
    const [sending,setSending]=React.useState(false);
    const [response,setResponse]=React.useState(null);
    const submission=React.useRef(null);
    const full=composeSpecification(specification,draft);
    const change=(key,value)=>{setValues(previous=>({...previous,[key]:value}));setResponse(null);};
    async function submit(event) {
      event.preventDefault();if(sending)return;
      const err={};
      if(!values.name.trim())err.name='Укажите имя';
      if(values.phone.replace(/\D/g,'').length<8)err.phone='Укажите телефон полностью';
      if(values.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))err.email='Проверьте адрес почты';
      if(!values.consent)err.consent='Подтвердите согласие на обработку данных';
      if([...values.comment].length>3000)err.comment='Не более 3000 символов';
      if([...full].length>32000)err.form='Объём технического задания превышает лимит формы. Скачайте полный файл и обратитесь на info@kotly.pro.';
      if(Object.keys(err).length){setErrors(err);return;}
      const payload={name:values.name.trim(),phone:values.phone.trim(),email:values.email.trim(),comment:values.comment.trim(),
        website:values.website,consent:true,consent_version:'kotly-consent-2026-11-24',configuration_version:4,
        specification:full,series_id:context.seriesId||'',size_id:context.sizeId||'',category_id:context.categoryId||draft.inputs.kind,
        page_url:location.origin+location.pathname};
      const fingerprint=JSON.stringify(payload);
      if(!submission.current||submission.current.fingerprint!==fingerprint)submission.current={fingerprint,id:crypto.randomUUID()};
      payload.submission_id=submission.current.id;
      if(new TextEncoder().encode(JSON.stringify(payload)).length>131072){setErrors({form:'Запрос превышает допустимый размер. Скачайте ТЗ и обратитесь на info@kotly.pro.'});return;}
      setSending(true);setErrors({});setResponse(null);
      try {
        const res=await fetch('/api/v1/leads-config.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
        let result;try{result=await res.json();}catch{throw new Error('Сервер не подтвердил приём. Подбор сохранён; попробуйте позже или напишите на info@kotly.pro.');}
        if(!res.ok){
          const fieldErrors=result.errors&&typeof result.errors==='object'?result.errors:{};
          const extra=Object.entries(fieldErrors).filter(([k])=>!['name','phone','email','comment','consent','form'].includes(k)).map(([,v])=>String(v));
          setErrors({...fieldErrors,form:[result.message||'Не удалось отправить запрос',...extra].join('. ')});return;
        }
        if(result.status!=='accepted'||!result.lead_id)throw new Error('Сервер не подтвердил номер заявки. Подбор сохранён.');
        setResponse({id:result.lead_id,sent:result.delivery==='sent',message:result.message});
      } catch(error){setErrors({form:error.message||'Связь с сервером прервана. Подбор сохранён; повторите отправку.'});}
      finally{setSending(false);}
    }
    return e('section',{className:'kp4-form-section','aria-label':'Запрос с полной комплектацией'},
      e('h3',{},'Отправить подбор инженеру'),
      note('В запрос войдут выбранное оборудование, вводные и вопросы для проверки. Комментарий можно дополнить ниже.'),
      e('details',{className:'kp4-request-preview'},e('summary',{},'Посмотреть полное техническое задание'),
        e('pre',{},full)),
      button('Скачать полное ТЗ',()=>downloadText(full),{className:'kp4-secondary'}),
      e('form',{onSubmit:submit,noValidate:true},
        e('div',{className:'kp4-honeypot','aria-hidden':'true'},e('label',{},'Сайт',e('input',{name:'website',tabIndex:-1,autoComplete:'off',value:values.website,onChange:event=>change('website',event.target.value)}))),
        field('Имя',e('input',{type:'text',name:'name',autoComplete:'name',required:true,maxLength:100,value:values.name,'aria-label':'Имя для запроса','aria-invalid':!!errors.name,onChange:event=>change('name',event.target.value)}),errors.name),
        field('Телефон',e('input',{type:'tel',name:'phone',autoComplete:'tel',required:true,maxLength:40,value:values.phone,'aria-label':'Телефон для запроса','aria-invalid':!!errors.phone,onChange:event=>change('phone',event.target.value)}),errors.phone),
        field('Электронная почта — необязательно',e('input',{type:'email',name:'email',autoComplete:'email',maxLength:120,value:values.email,'aria-label':'Почта для запроса','aria-invalid':!!errors.email,onChange:event=>change('email',event.target.value)}),errors.email),
        field('Комментарий',e('textarea',{name:'comment',rows:3,maxLength:3000,value:values.comment,'aria-label':'Комментарий к подбору',onChange:event=>change('comment',event.target.value)}),errors.comment),
        e('label',{className:'kp4-consent'},e('input',{type:'checkbox',checked:values.consent,onChange:event=>change('consent',event.target.checked)}),
          e('span',{},'Даю согласие на ',e('a',{href:'/soglasie/',target:'_blank',rel:'noopener'},'обработку персональных данных'),' и ознакомлен с ',e('a',{href:'/politika/',target:'_blank',rel:'noopener'},'политикой конфиденциальности'),'.')),
        errors.consent?note(errors.consent,'error'):null,
        errors.form?e('p',{className:'kp4-error',role:'alert'},errors.form):null,
        response?e('p',{className:'kp4-success',role:'status'},'Заявка '+response.id+'. '+(response.sent?'Отправлена на почту.':'Сохранена в очереди отправки.')):null,
        e('button',{type:'submit',disabled:sending,className:'kp4-primary-button'},sending?'Отправляем…':'Отправить полный подбор')),
      e('p',{className:'kp4-small'},'Почта проекта: ',e('a',{href:'mailto:info@kotly.pro'},'info@kotly.pro')));
  }

  function ConfigurationPanel({context='constructor',showForm=true,readOnly=false,fullSpecification=''}) {
    const [draft]=useSharedDraft(React);
    const [message,setMessage]=React.useState('');
    const storageState=useStorageState(React);
    const extra=core.COMPONENT_SLOTS.filter(s=>!PRIMARY_SLOTS.includes(s.id));
    const clear=()=>{clearDraft();if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('kotly:configuration-reset'));setMessage('Подбор очищен.');};
    return e('section',{className:'kp4-panel','data-configuration-context':context},
      e('div',{className:'kp4-panel-heading'},e('div',{},e('p',{className:'kp4-eyebrow'},'Единый подбор оборудования'),e('h2',{},readOnly?'Проверьте комплектацию':'Состав оборудования')),
        !readOnly?button('Очистить подбор',clear,{className:'kp4-text-button'}):null),
      context==='card'?note('Выберите горелку, насосы и другое оборудование. Подбор сохранится при переходе в конструктор котельной.'):null,
      !readOnly?e('div',{},
        context==='constructor'?e(SharedInputs,{draft}):e(SharedInputs,{draft,compact:true}),
        context==='card'?e(CardEngineeringInputs,{draft}):null,
        context==='constructor'?e(PrimaryChoice,{draft}):null,
        e('div',{className:'kp4-components-grid'},core.COMPONENT_SLOTS.filter(s=>PRIMARY_SLOTS.includes(s.id)).map(slot=>e(ComponentChoice,{key:slot.id,slot,draft}))),
        e('details',{className:'kp4-more-components'},e('summary',{},'Дополнительные системы и оборудование'),
          e('div',{className:'kp4-components-grid'},extra.map(slot=>e(ComponentChoice,{key:slot.id,slot,draft}))))):null,
      e(SelectionSummary,{draft,editable:!readOnly}),
      ['constructor','review'].includes(context)?e(PriceOptions,{draft,readOnly}):null,
      e(Checks,{draft}),e(PriceSummary,{draft}),
      !readOnly?field('Особые требования',e('textarea',{'aria-label':'Особые требования к комплектации',value:draft.notes,rows:2,maxLength:2000,
        onChange:event=>updateDraft(d=>({...d,notes:event.target.value}))})):null,
      storageState.status==='unavailable'||storageState.status==='invalid'?note(storageState.message||'Локальное сохранение недоступно.'):null,
      message?e('p',{role:'status',className:'kp4-small'},message):null,
      context==='card'?e('div',{className:'kp4-actions'},
        e('a',{href:'/kotelnaya/',className:'kp4-primary-button'},'Продолжить в конфигураторе котельной'),
        e('a',{href:'#request',className:'kp4-secondary'},'Отправить подбор')):null,
      showForm?e(SpecificationForm,{specification:fullSpecification}):null);
  }

  function AnalogResults({row,onChoose}) {
    const [draft]=useSharedDraft(React),[count,setCount]=React.useState(8);
    const fuel=draft.inputs.fuel||'';
    const result=core.findAnalogCandidates(row.id,cat,{fuel,tolerance:0.15});
    return e('section',{className:'kp4-analogs',id:'equipment-analogs'},
      e('h3',{},'Кандидаты для сравнения'),
      result.status==='ok'?e('div',{},note('Конкретные модели того же назначения с номинальной производительностью в пределах ±15%. Топливо: '+(FUEL_LABELS[fuel]||'не задано')+'. Список не подтверждает взаимозаменяемость.'),
        e('p',{},'Найдено: '+result.total),
        e('div',{className:'kp4-analog-grid'},result.candidates.slice(0,count).map(c=>e('article',{key:c.model.id},
          e('a',{href:c.model.url},c.model.brand+' '+c.model.model),
          e('p',{},n(c.value)+' '+c.unit),
          c.notes?.length?e('p',{className:'kp4-small'},c.notes.join(' ')):null,
          button('Выбрать для комплектации',()=>{updateDraft(d=>core.selectPrimary(d,c.model.id,cat));onChoose?.();},{className:'kp4-secondary'})))),
        result.total>count?button('Показать ещё',()=>setCount(c=>c+8),{className:'kp4-secondary'}):null):note(result.reason||'Для поиска по мощности требуется конкретный типоразмер с опубликованной производительностью.'));
  }

  function MiniConfigurator({row}) {
    const [draft]=useSharedDraft(React),[open,setOpen]=React.useState(false),[analogs,setAnalogs]=React.useState(false),[error,setError]=React.useState('');
    const c=core.getModelContext(row.id,cat);
    React.useEffect(()=>{
      const show=event=>{if(event.detail===row.id)setAnalogs(true);};
      window.addEventListener('kotly:show-analogs',show);
      return()=>window.removeEventListener('kotly:show-analogs',show);
    },[row.id]);
    const selected=draft.primary?.modelId===row.id || Object.values(draft.components||{}).some(x=>x.modelId===row.id);
    const choose=()=>safeAct(()=>{
      updateDraft(d=>c?.requiresEditorialReview?core.addSourceRequest(d,row.id,cat):c?.slot==='boiler'?core.selectPrimary(d,row.id,cat):
        core.COMPONENT_SLOTS.some(s=>s.id===c?.slot)?core.setComponent(d,c.slot,{modelId:row.id,quantity:1},cat):core.addSourceRequest(d,row.id,cat));
      setOpen(true);
    },setError);
    return e('section',{id:'equipment-configuration',className:'kp4-mini','aria-label':'Комплектация выбранного оборудования'},
      e('div',{className:'kp4-panel-heading'},e('div',{},e('p',{className:'kp4-eyebrow'},'Подбор в одной карточке'),
        e('h2',{},c?.slot==='boiler'?'Собрать комплект с этим котлом':'Добавить оборудование в инженерный запрос')),
        e('div',{className:'kp4-actions'},
          button(c?.requiresEditorialReview?'Добавить вопрос по серии':selected?'Обновить выбранную комплектацию':c?.slot==='boiler'?'Выбрать котёл и компоненты':'Добавить в подбор',choose,{className:'kp4-primary-button'}),
          c?.slot==='boiler'&&!c.requiresEditorialReview?button(analogs?'Скрыть кандидатов':'Подобрать аналоги',()=>setAnalogs(v=>!v),{className:'kp4-secondary'}):null)),
      selected?e('p',{role:'status',className:'kp4-success'},'Эта '+(row.recordType==='series'?'серия':'модель')+' находится в подборе.'):null,
      !selected&&draft.primary&&c?.slot==='boiler'?note('В текущем подборе уже есть котёл. Выбор этой карточки заменит его; сопутствующие позиции сохранятся для повторной проверки.'):null,
      error?note(error,'error'):null,
      (open||selected)?e(ConfigurationPanel,{context:'card',showForm:false}):note('Добавьте модель, выберите топливо и производителей сопутствующего оборудования. Весь состав перейдёт в общую заявку.'),
      analogs?e(AnalogResults,{row,onChoose:()=>setOpen(true)}):null);
  }
  return {ConfigurationPanel,SpecificationForm,MiniConfigurator,PriceSummary,SelectionSummary,Checks,composeSpecification};
}
