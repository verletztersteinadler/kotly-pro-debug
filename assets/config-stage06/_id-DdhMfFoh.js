import {buildModelView} from '/assets/catalogue-model-view-stage06.js';
import data from '/assets/catalogue-data-stage06.js';
import {createConfiguratorUI} from '/assets/configuration-stage06/ui.js';
import {getModelContext} from '/assets/configuration-stage06/configuration.js';
import {qp as getReact,Kp as getJSX,Wp as Link,b as getSeries,m as getBrand,r as Route} from './index-DDgJeQTD.js';
const React=getReact(),jsx=getJSX();
const h=(type,props,...children)=>jsx.jsx(type,{...props,...(children.length?{children:children.length===1?children[0]:children}:{})});
const UI=createConfiguratorUI({React,h,data});
function ModelRequest({row,context}) {
  return h(UI.SpecificationForm,{context,specification:'Запрос по карточке: '+row.brand+' '+row.model+'\nАдрес карточки: https://kotly.pro'+row.url+'\nID карточки: '+row.id});
}
function component(){
  const row=Route.useLoaderData();
  return buildModelView(h,{Link,LeadForm:ModelRequest,Configurator:UI.MiniConfigurator,data,row,brand:getBrand(row.slug),series:getSeries(row.seriesId),reviewRequired:getModelContext(row.id,data)?.requiresEditorialReview});
}
export {component};
