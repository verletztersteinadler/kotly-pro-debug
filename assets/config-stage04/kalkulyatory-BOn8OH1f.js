/* KOTLY_STAGE04_CALCULATOR_STANDALONE */
import{qp as __kp4CalculatorGetReact}from'./index-DDgJeQTD.js';
const __kp4CalculatorReact=__kp4CalculatorGetReact();
import{Kp as e,Wp as t}from"./index-DDgJeQTD.js";var n=e();function r(){__kp4CalculatorReact.useEffect(()=>{
  let cancelled=false,dispose=()=>{};
  import('/assets/configuration-stage04/standalone.js').then(module=>{
    if(cancelled)return;
    const cleanup=module.initStandalonePrice();
    if(typeof cleanup==='function')dispose=cleanup;
  }).catch(error=>{
    if(!cancelled)console.error('Котлы Pro: калькулятор стоимости не загружен',error);
  });
  return()=>{cancelled=true;dispose();};
},[]);return(0,n.jsxs)(`main`,{className:`mx-auto max-w-6xl px-4 py-8`,children:[(0,n.jsx)(`h1`,{className:`font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl`,children:`Инженерные калькуляторы и подбор оборудования`}),(0,n.jsx)(`p`,{className:`mt-3 max-w-2xl text-sm leading-relaxed text-muted`,children:`Подберите оборудование по техническим параметрам и получите конфигурацию котельной. Расчётные результаты носят предварительный характер и требуют инженерной проверки.`}),(0,n.jsxs)(`div`,{className:`mt-6 grid gap-3 sm:grid-cols-2`,children:[(0,n.jsxs)(`article`,{className:`rounded-3xl border border-line bg-surface p-5`,children:[(0,n.jsx)(`h2`,{className:`font-display text-2xl font-extrabold leading-tight`,children:`Подбор котлов`}),(0,n.jsx)(`p`,{className:`mt-2 text-sm leading-relaxed text-muted`,children:`Поиск и фильтрация оборудования по техническим характеристикам и производителям.`}),(0,n.jsx)(t,{to:`/`,hash:`podbor`,className:`mt-4 inline-flex h-11 items-center rounded-sm bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-hover`,children:`Перейти к подбору`})]}),(0,n.jsxs)(`article`,{className:`rounded-3xl border border-line bg-surface p-5`,children:[(0,n.jsx)(`h2`,{className:`font-display text-2xl font-extrabold leading-tight`,children:`Конструктор котельной`}),(0,n.jsx)(`p`,{className:`mt-2 text-sm leading-relaxed text-muted`,children:`Тепловая нагрузка, температурный режим, конфигурация котлов и запрос технического решения.`}),(0,n.jsx)(t,{to:`/kotelnaya`,className:`mt-4 inline-flex h-11 items-center rounded-sm bg-ink px-4 text-sm font-semibold text-bg hover:bg-ink/80`,children:`Сформировать конфигурацию`})]})]}),(0,n.jsx)(`p`,{className:`mt-6 max-w-2xl text-xs leading-relaxed text-muted`,children:`Если исходных данных недостаточно, оставьте запрос инженеру: точные характеристики и совместимость подтвердятся на этапе проектирования.`})]})}export{r as component};