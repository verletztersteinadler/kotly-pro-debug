/* No DOM subtree replacement, form reset, network request or storage write. */
(()=>{'use strict';
  let header=null,resize=null,lastHeight=-1,queued=false;
  const measure=()=>{
    queued=false;
    const current=document.querySelector('header:not([data-kp6-legacy-header])');
    if(current!==header){if(resize)resize.disconnect();header=current;lastHeight=-1;if(header&&typeof ResizeObserver==='function'){resize=new ResizeObserver(schedule);resize.observe(header)}}
    if(!header)return;
    const next=Math.ceil(header.getBoundingClientRect().height);
    if(next!==lastHeight){lastHeight=next;document.documentElement.style.setProperty('--kp6-header-height',next+'px')}
  };
  function schedule(){if(!queued){queued=true;requestAnimationFrame(measure)}}
  document.addEventListener('click',event=>{
    const skip=event.target.closest?.('a.kp6-skip');
    if(!skip)return;
    const target=document.getElementById('kp6-main');
    if(!target)return;
    event.preventDefault();target.focus({preventScroll:true});
    target.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  });
  // Attribute-only enhancement of scrollable tables; no React-owned nodes moved.
  const tableFocus=()=>document.querySelectorAll('.kp4-table-wrap').forEach(el=>{
    if(el.scrollWidth>el.clientWidth+1){el.setAttribute('tabindex','0');el.setAttribute('role','region');el.setAttribute('aria-label','Выбранное оборудование — таблица с горизонтальной прокруткой')}
  });
  let pending=false;
  const refresh=()=>{schedule();if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;tableFocus()})}};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',refresh,{once:true});else refresh();
  window.addEventListener('resize',refresh,{passive:true});
  window.addEventListener('popstate',refresh);
  document.addEventListener('change',refresh);
  document.addEventListener('kotly:constructor-ready',refresh);
  document.addEventListener('kotly:route-ready',refresh);
  // Header replacements occur on route changes. Observe body children only,
  // never all catalogue descendants or input values.
  const start=()=>new MutationObserver(refresh).observe(document.body,{childList:true});
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
})();
