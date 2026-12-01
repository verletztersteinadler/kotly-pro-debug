/* KOTLY_STAGE03_CATALOGUE_LISTS */
import {Gp as navigateHook,Kp as jsxRuntime,i as Route} from './index-DDgJeQTD.js';
import {ModelCatalog} from './catalog-lists-ui-stage03.js';
const {jsx}=jsxRuntime();
function component(){const search=Route.useSearch(),navigate=navigateHook({from:'/modeli/'});
return jsx(ModelCatalog,{search,onChange:patch=>navigate({search:old=>{const next={...old,...patch};for(const key of Object.keys(next))if(next[key]===undefined||next[key]==='')delete next[key];return next},replace:true,resetScroll:false})});}
export {component};
