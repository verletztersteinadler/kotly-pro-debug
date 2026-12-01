/* Progressive enhancement only: does not take control of React state. */
(()=>{'use strict';
const init=()=>{
  if(document.getElementById('kotly-top'))return;
  const button=document.createElement('button');button.id='kotly-top';button.type='button';button.textContent='↑';button.setAttribute('aria-label','Вернуться к началу страницы');button.title='Наверх';
  button.addEventListener('click',()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));document.body.appendChild(button);
  let busy=false;const update=()=>{busy=false;button.classList.toggle('is-visible',window.scrollY>220)};
  window.addEventListener('scroll',()=>{if(!busy){busy=true;requestAnimationFrame(update)}},{passive:true});update();
  /* Close native details menus using Escape, and preserve expected keyboard behavior. */
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){const details=e.target.closest?.('details[open]');if(details){details.open=false;details.querySelector(':scope > summary')?.focus()}}});
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
