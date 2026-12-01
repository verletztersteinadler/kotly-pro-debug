import {getDraft} from './store.js';
import {composeSpecification} from './ui.js';
const attempts=new Map();
function stableId(base,payload){
  const fingerprint=JSON.stringify(payload),prior=attempts.get(base);
  if(prior?.fingerprint===fingerprint)return prior.id;
  const id=prior?crypto.randomUUID():base;
  attempts.set(base,{fingerprint,id});return id;
}
export function augmentLeadPayload(original){
  const draft=getDraft();
  const hasSelection=!!draft.primary||Object.keys(draft.components||{}).length>0||draft.sourceRequests?.length>0;
  const payload={...original};
  let url='/api/v1/leads.php';
  if(hasSelection){
    payload.specification=composeSpecification('Контекст обращения: '+(payload.page_url||'')+'\nСерия: '+(payload.series_id||'не указана')+'\nТипоразмер: '+(payload.size_id||'не указан'),draft);
    payload.configuration_version=4;
    if([...payload.specification].length>32000)throw new Error('Техническое задание слишком большое. Откройте конструктор и скачайте полный файл.');
    url='/api/v1/leads-config.php';
  }
  const base=String(payload.submission_id||crypto.randomUUID());delete payload.submission_id;
  payload.submission_id=stableId(base,payload);
  if(new TextEncoder().encode(JSON.stringify(payload)).length>(hasSelection?131072:32768))throw new Error('Запрос превышает допустимый размер. Скачайте техническое задание в конструкторе.');
  return {url,payload};
}
