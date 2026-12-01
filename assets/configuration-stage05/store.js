import catalogue from '/assets/catalogue-data-stage03.js';
import {createDraft,normalizeDraft,readDraft,writeDraft,CONFIG_STORAGE_KEY} from './configuration.js';

let draft=createDraft();
let initialized=false;
let storageState={status:'empty',message:'',initialized:false};
const listeners=new Set();
const copy=value=>JSON.parse(JSON.stringify(value));
function storage(){try{return typeof window==='undefined'?null:window.localStorage;}catch{return null;}}
function emit(){for(const listener of [...listeners])listener(copy(draft));}
function initialize(){
  if(initialized||typeof window==='undefined')return;
  initialized=true;
  const loaded=readDraft(storage(),catalogue);
  draft=loaded.draft;
  storageState={status:loaded.status,message:loaded.message||'',initialized:true};
  // A migrated v4 draft is written once under the new key. Its original is
  // retained, and storage errors never prevent using the current tab.
  if(loaded.migratedFrom===4){
    const saved=writeDraft(storage(),draft,catalogue);
    storageState={status:saved.status,message:saved.message||'',initialized:true,migratedFrom:4};
  }
  window.addEventListener('storage',event=>{
    if(event.key!==CONFIG_STORAGE_KEY)return;
    const result=readDraft(storage(),catalogue,{allowMigration:false});const changed=JSON.stringify(draft)!==JSON.stringify(result.draft);
    draft=result.draft;storageState={status:result.status,message:result.message||'',initialized:true};
    if(changed)emit();
  });
}
export function getDraft(){initialize();return copy(draft);}
export function getStorageState(){initialize();return {...storageState};}
export function setDraft(next){
  initialize();
  const normalized=normalizeDraft(next,catalogue);
  const changed=JSON.stringify(draft)!==JSON.stringify(normalized);
  if(!changed)return copy(draft);
  draft=normalized;
  if(typeof window!=='undefined'){
    const result=writeDraft(storage(),draft,catalogue);
    storageState={status:result.status,message:result.message||'',initialized:true};
  }
  emit();return copy(draft);
}
export function updateDraft(mutator){return setDraft(typeof mutator==='function'?mutator(getDraft()):mutator);}
export function clearDraft(){
  initialize();draft=createDraft();
  if(typeof window!=='undefined'){
    const target=storage();
    const result=writeDraft(target,draft,catalogue);
    storageState={status:result.status,message:result.message||'',initialized:true};
    try {
      // Explicit user reset applies equally from a card and from the wizard.
      // Keep the empty v5 draft so old configuration cannot be reimported.
      for(const key of ['kotly.pro.configuration.v4','kotly.pro.wizard.v4','kotly.pro.wizard.v5'])target?.removeItem(key);
    } catch {storageState={status:'unavailable',message:'Текущий подбор очищен, но браузер не разрешил удалить все сохранённые вводные.',initialized:true};}
  }
  emit();return copy(draft);
}
export function subscribe(listener){initialize();listeners.add(listener);return()=>listeners.delete(listener);}
export function useSharedDraft(React){
  // The first client render is identical to exported HTML. Saved data is read
  // after hydration; no personal form fields are written to browser storage.
  const [current,setCurrent]=React.useState(()=>createDraft());
  React.useEffect(()=>{initialize();setCurrent(copy(draft));return subscribe(setCurrent);},[]);
  return [current,updateDraft];
}
export {catalogue};

export function useStorageState(React){
  const [state,setState]=React.useState(()=>({status:'empty',message:'',initialized:false}));
  React.useEffect(()=>{initialize();setState(getStorageState());return subscribe(()=>setState(getStorageState()));},[]);
  return state;
}
