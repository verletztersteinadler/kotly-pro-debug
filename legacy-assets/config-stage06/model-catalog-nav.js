/* Stage 6: retain the legacy enhancement only when its destination is absent. */
(()=>{'use strict';
  function hasModelDestination(nav){
    return Array.from(nav.querySelectorAll('a[href]')).some(link=>{
      try{
        const url=new URL(link.getAttribute('href'),location.href);
        return url.origin===location.origin&&url.pathname.replace(/\/+$/,'')==='/modeli';
      }catch{return false}
    });
  }
  function init(){
    if(/^\/kotelnaya\/?$/.test(location.pathname)&&window.__kotlyConstructorReady!==true)return;
    const headerNav=document.querySelector('header nav');
    if(!headerNav||hasModelDestination(headerNav))return;
    const link=document.createElement('a');
    link.href='/modeli/';link.textContent='Модели';
    link.setAttribute('data-model-link','1');
    link.style.cssText='font-weight:700;color:#f5c1ce';
    headerNav.append(link);
  }
  document.addEventListener('kotly:constructor-ready',init);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
  let attempts=0;
  const timer=setInterval(()=>{init();if(++attempts>15)clearInterval(timer)},700);
})();
