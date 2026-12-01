import {estimatePackage} from './pricing.js';
import prices from './legacy-price-data.js';
let activeMount=null;
export function initStandalonePrice(){
  const noop=()=>{};
  if(!/^\/kalkulyatory\/?$/.test(location.pathname))return noop;
  if(activeMount?.area.isConnected)return activeMount.cleanup;
  if(activeMount)activeMount.cleanup();
  if(document.getElementById('kotly-estimate'))return noop;
  const main=document.querySelector('main');if(!main)return noop;
  const area=document.createElement('section');area.id='kotly-estimate';area.className='kp4-panel';
  area.setAttribute('aria-label','Табличный ориентир стоимости');
  area.innerHTML='<h2>Предварительный ориентир стоимости</h2><p class="kp4-note">Оценка по сохранённой таблице типовых комплектаций. Для выбора конкретных моделей откройте конфигуратор котельной.</p><div class="kp4-inputs"><label class="kp4-field"><span>Тип котельной</span><select aria-label="Тип для оценки" data-field="mode"><option value="water">Водогрейная</option><option value="oil">Термомасляная</option><option value="steam">Паровая</option></select></label><label class="kp4-field"><span>Тепловая нагрузка, кВт</span><input type="text" inputmode="decimal" aria-label="Нагрузка для оценки" data-field="capacity"/></label><label class="kp4-field"><span>Топливо</span><select aria-label="Топливо для оценки" data-field="fuel"><option value="gas">Газ</option><option value="liquid">Жидкое</option><option value="mixed">Комбинированное</option></select></label></div><div aria-live="polite"><strong class="kp4-price-main" data-output="amount"></strong><p data-output="row"></p><ul data-output="warnings"></ul></div><a href="/kotelnaya/" class="kp4-secondary">Сформировать комплектацию котельной</a>';
  const intro=main.querySelector('h1 + p');
  if(intro)intro.insertAdjacentElement('afterend',area);else main.append(area);
  const find=name=>area.querySelector('[data-field="'+name+'"]');
  function refresh(){
    const result=estimatePackage({mode:find('mode').value,capacity:find('capacity').value,capacityUnit:'kW',fuel:find('fuel').value},prices);
    area.querySelector('[data-output="amount"]').textContent=result.amount==null?'Стоимость уточняется':new Intl.NumberFormat('ru-RU').format(result.amount)+' ₽';
    area.querySelector('[data-output="row"]').textContent=result.amount==null?'Введите нагрузку и проверьте условия расчёта.':'Табличный вариант: '+result.selectedCapacity+' кВт; котлов '+result.standardBoilerCount+'.';
    const warnings=area.querySelector('[data-output="warnings"]');warnings.replaceChildren();
    const texts=result.warnings.map(w=>w.message);
    if(find('mode').value==='steam')texts.unshift('Для этого расчёта нужна тепловая нагрузка в кВт. Паропроизводительность в кг/ч или т/ч нельзя подставлять вместо неё.');
    for(const text of texts){const li=document.createElement('li');li.textContent=text;warnings.append(li);}
  }
  const controls=Array.from(area.querySelectorAll('select,input'));
  for(const control of controls)control.addEventListener('input',refresh);
  let disposed=false;
  const cleanup=()=>{
    if(disposed)return;
    disposed=true;
    for(const control of controls)control.removeEventListener('input',refresh);
    area.remove();
    if(activeMount?.area===area)activeMount=null;
  };
  activeMount={area,cleanup};
  refresh();
  return cleanup;
}
