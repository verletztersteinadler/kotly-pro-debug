import prices from './reference-prices.js';
import {estimateReferencePackage,estimateReferenceBoiler,toggleReferenceOption} from './reference-pricing.js';
import {referenceMoney,referenceNumber,referenceRowLabel,referenceVat} from './reference-ui.js';
let activeMount=null;
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const typeLabels={water_boiler:'Водогрейный котёл',superheated_water_boiler:'Котёл на перегретой воде',steam_boiler:'Паровой котёл',thermal_oil_boiler:'Термомасляный котёл',air_heater:'Теплогенератор'};

export function initStandalonePrice(){
  const noop=()=>{};
  if(!/^\/kalkulyatory\/?$/.test(location.pathname))return noop;
  if(activeMount?.area.isConnected)return activeMount.cleanup;
  if(activeMount)activeMount.cleanup();
  if(document.getElementById('kotly-estimate'))return noop;
  const main=document.querySelector('main');if(!main)return noop;
  const area=document.createElement('section');area.id='kotly-estimate';area.className='kp4-panel kp7-reference';
  area.setAttribute('aria-label','Ориентировочная стоимость котлов и котельных');
  area.innerHTML=`<h2>Ориентировочная стоимость котлов и котельных</h2>
    <p class="kp4-note">Выберите тип, мощность и состав поставки. Расчёт помогает оценить бюджет; стоимость конкретной марки уточняется при подборе.</p>
    <div class="kp7-price-tabs" role="group" aria-label="Что рассчитать">
      <button type="button" class="kp4-secondary" data-tab="plant" aria-pressed="true">Котельная</button>
      <button type="button" class="kp4-secondary" data-tab="equipment" aria-pressed="false">Отдельный котёл или теплогенератор</button>
    </div>
    <div data-pane="plant">
      <div class="kp4-inputs">
        <label class="kp4-field"><span>Тип котельной</span><select data-field="mode" aria-label="Тип для оценки"><option value="H">Водогрейная</option><option value="MV">Термомасляная</option><option value="P">Паровая</option></select></label>
        <label class="kp4-field"><span data-label="capacity">Тепловая мощность, кВт</span><input type="text" inputmode="decimal" data-field="capacity" aria-label="Нагрузка для оценки" placeholder="Например, 1000"/></label>
        <label class="kp4-field"><span>Количество котлов</span><select data-field="boilers" aria-label="Количество котлов для оценки"><option value="">Любое по таблице</option><option value="1">1</option><option value="2" selected>2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label>
        <label class="kp4-field"><span>Топливо</span><select data-field="fuel" aria-label="Топливо для оценки"><option value="gas">Газ</option><option value="liquid">Жидкое</option><option value="mixed">Газ / жидкое</option></select></label>
        <label class="kp4-field" data-water><span>Система теплоснабжения</span><select data-field="circuit" aria-label="Система для оценки"><option value="unspecified">Определить проектом</option><option value="closed">Закрытая</option><option value="open">Открытая</option></select></label>
        <label class="kp4-field" data-water><span>ГВС в требованиях</span><select data-field="dhw" aria-label="ГВС для оценки"><option value="no">Без ГВС</option><option value="yes">С ГВС</option></select></label>
      </div>
      <label class="kp4-field kp7-row-choice"><span>Табличный вариант</span><select data-field="row" aria-label="Табличный вариант для оценки"></select></label>
      <p class="kp4-note" data-output="unitNote"></p>
      <details class="kp7-options-details"><summary>Дополнительная комплектация и работы</summary><div data-options class="kp5-option-list"></div></details>
      <section class="kp7-result" aria-live="polite"><h3>Ориентировочная стоимость</h3><strong class="kp4-price-main" data-output="amount"></strong><p data-output="row"></p><ul data-output="costs"></ul><ul data-output="warnings"></ul></section>
      <a href="/kotelnaya/" class="kp4-secondary">Сформировать комплектацию котельной</a>
    </div>
    <div data-pane="equipment" hidden>
      <div class="kp4-inputs">
        <label class="kp4-field"><span>Тип оборудования</span><select data-field="equipmentType" aria-label="Тип отдельного оборудования">${Object.entries(typeLabels).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>
        <label class="kp4-field"><span data-label="equipmentCapacity">Мощность, кВт</span><input type="text" inputmode="decimal" data-field="equipmentCapacity" aria-label="Мощность отдельного оборудования" placeholder="Например, 1000"/></label>
      </div>
      <section class="kp7-result" aria-live="polite"><h3>Ценовой ориентир оборудования</h3><strong class="kp4-price-main" data-output="equipmentAmount"></strong><p data-output="equipmentDetails"></p><ul data-output="equipmentWarnings"></ul></section>
      <p class="kp4-note">Диапазон учитывает разные варианты исполнения. Это ориентир по типу и мощности, а не цена конкретного производителя. Комплектность и НДС уточняются.</p>
      <a href="/modeli/" class="kp4-secondary">Подобрать оборудование</a>
    </div>`;
  const intro=main.querySelector('h1 + p');if(intro)intro.insertAdjacentElement('afterend',area);else main.append(area);
  const find=name=>area.querySelector('[data-field="'+name+'"]');
  const output=name=>area.querySelector('[data-output="'+name+'"]');
  let mode=null,selectedKeys=[];
  function writeList(node,texts){node.replaceChildren();for(const text of texts){const li=document.createElement('li');li.textContent=text;node.append(li);}}
  function renderOptions(result){
    const defs=result.selectedRow?.options||[...new Map((prices.plants[mode]||[]).flatMap(r=>r.options).map(o=>[o.key,{...o,kind:'pending'}])).values()];
    const choices=area.querySelector('[data-options]');
    choices.innerHTML=defs.map(opt=>{
      const price=opt.kind==='amount'?referenceMoney(opt.amount_rub):opt.kind==='percent'?'+'+referenceNumber(opt.rate*100)+'%; база уточняется':opt.kind==='pending'?'После выбора варианта':'Цена уточняется';
      return `<label class="kp5-option-row"><input type="checkbox" data-option="${escape(opt.key)}" ${selectedKeys.includes(opt.key)?'checked':''}/><span><strong>${escape(opt.label)}</strong><span class="kp5-option-amount">${escape(price)}</span></span></label>`;
    }).join('');
    for(const key of selectedKeys.filter(k=>!defs.some(o=>o.key===k))){
      const label=document.createElement('label');label.className='kp5-option-row';
      const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=true;checkbox.dataset.option=key;
      const span=document.createElement('span');span.textContent=key+' — цена и применимость уточняются';label.append(checkbox,span);choices.append(label);
    }
  }
  function refresh(){
    const newMode=find('mode').value;
    if(newMode!==mode){
      mode=newMode;
      find('row').innerHTML=`<option value="">${mode==='P'?'Выберите строку по индексу':'Автоматически по нагрузке и количеству'}</option>`+(prices.plants[mode]||[]).map(row=>`<option value="${row.id}">${escape(referenceRowLabel(row))}</option>`).join('');
      find('capacity').disabled=mode==='P';
      area.querySelector('[data-label="capacity"]').textContent=mode==='P'?'Производительность требует уточнения':'Тепловая мощность, кВт';
      for(const node of area.querySelectorAll('[data-water]'))node.hidden=mode!=='H';
    }
    const result=estimateReferencePackage({mode,capacity:find('capacity').value,capacityUnit:'kW',boilerCount:find('boilers').value||null,fuel:find('fuel').value,circuit:find('circuit').value,dhw:mode==='H'&&find('dhw').value==='yes',rowId:find('row').value||null,optionKeys:selectedKeys},prices);
    output('amount').textContent=result.indicativeTotal!=null?referenceMoney(result.indicativeTotal):result.knownSubtotal!=null?'Известная часть: '+referenceMoney(result.knownSubtotal):'Стоимость уточняется';
    output('row').textContent=result.selectedRow?referenceRowLabel(result.selectedRow)+'. '+referenceVat(result.selectedRow):'Введите мощность и количество котлов либо выберите строку таблицы.';
    output('unitNote').textContent=mode==='P'?'В таблице паровых котельных указаны противоречивые единицы. Индекс строки не приравнивается к кВт или кг/ч. До уточнения доступен только ручной выбор строки.':mode==='H'?'Тип открытой/закрытой системы фиксируется в требованиях. Независимый котловой контур и блок ГВС выбираются отдельно в дополнительной комплектации.':'';
    writeList(output('costs'),[...(result.baseAmount!=null?['Базовая комплектация: '+referenceMoney(result.baseAmount)]:[]),...(result.options||[]).map(o=>(o.label||o.key)+': '+referenceMoney(o.amount))]);
    writeList(output('warnings'),(result.warnings||[]).map(w=>w.message));renderOptions(result);
    const equipmentType=find('equipmentType').value,isSteam=equipmentType==='steam_boiler';
    area.querySelector('[data-label="equipmentCapacity"]').textContent=isSteam?'Паропроизводительность, кг/ч':'Мощность, кВт';
    const boiler=estimateReferenceBoiler({type:equipmentType,capacity:find('equipmentCapacity').value,capacityUnit:isSteam?'kg/h':'kW'},prices);
    output('equipmentAmount').textContent=boiler.min==null?'Введите мощность или производительность':referenceMoney(boiler.min)+(boiler.max!==boiler.min?' — '+referenceMoney(boiler.max):'');
    output('equipmentDetails').textContent=boiler.rows?.length?'Вариантов в расчёте: '+boiler.rows.length+'. Стоимость за одну единицу оборудования.':'';
    writeList(output('equipmentWarnings'),(boiler.warnings||[]).map(w=>w.message));
  }
  const onInput=event=>{if(event.target.matches('[data-field]'))refresh();};
  const onChange=event=>{const key=event.target.dataset.option;if(!key)return;selectedKeys=toggleReferenceOption(selectedKeys,key,event.target.checked);refresh();};
  const onClick=event=>{const target=event.target.closest('[data-tab]');if(!target)return;for(const tab of area.querySelectorAll('[data-tab]'))tab.setAttribute('aria-pressed',String(tab===target));for(const pane of area.querySelectorAll('[data-pane]'))pane.hidden=pane.dataset.pane!==target.dataset.tab;};
  area.addEventListener('input',onInput);area.addEventListener('change',onChange);area.addEventListener('click',onClick);
  let disposed=false;
  const cleanup=()=>{if(disposed)return;disposed=true;area.removeEventListener('input',onInput);area.removeEventListener('change',onChange);area.removeEventListener('click',onClick);area.remove();if(activeMount?.area===area)activeMount=null;};
  activeMount={area,cleanup};refresh();return cleanup;
}
