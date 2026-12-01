import {buildModelView} from "/assets/catalogue-model-view-stage03.js";
import __catalogue from "/assets/catalogue-data-stage03.js";
import{Cp as e,Ep as t,Kp as n,Wp as r,b as i,m as a,r as o,v as s,xp as c}from"./index-DDgJeQTD.js";var l=n();function u(){let row=o.useLoaderData();const h=(type,props,...children)=>l.jsx(type,{...props,...(children.length?{children:children.length===1?children[0]:children}:{})});return buildModelView(h,{Link:r,LeadForm:s,data:__catalogue,row,brand:a(row.slug),series:i(row.seriesId)})}export{u as component};
