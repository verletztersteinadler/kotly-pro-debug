// The contact document works independently of the catalogue application.
const indexes = new Map();
async function searchIndex(mode) {
  if (!indexes.has(mode)) {
    const request = fetch('/assets/contact-search-' + mode + '.json').then(response => {
      if (!response.ok) throw new Error('Search index unavailable');
      return response.json();
    }).catch(error => {
      indexes.delete(mode);
      throw error;
    });
    indexes.set(mode, request);
  }
  return indexes.get(mode);
}

const letters = 'абвгдежзийклмнопрстуфхцчшщъыьэюя';
const latin = 'a b v g d e zh z i j k l m n o p r s t u f h c ch sh sch _ y _ e yu ya'.split(' ');
function normalize(text) {
  return text.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/[а-я]/g, c => latin[letters.indexOf(c)].replace('_', ''));
}

function bindSearch(form) {
  const input = form.elements['catalog-search'];
  const modes = [...form.querySelectorAll('[aria-pressed]')];
  const list = document.createElement('ul');
  list.className = 'absolute left-0 right-0 top-full z-40 mt-1 max-h-80 overflow-y-auto rounded-xl bg-[#0c1520] py-1 text-white shadow-lg';
  list.setAttribute('aria-label', 'Подсказки поиска');
  form.after(list);
  let version = 0;
  let mode = 'brands';
  function close() {
    version++;
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  }
  close();
  const resultsUrl = () => (mode === 'brands' ? '/' : '/modeli/') + '?q=' + encodeURIComponent(input.value.trim());
  function link(label, href) {
    const item = document.createElement('li');
    const anchor = document.createElement('a');
    anchor.className = 'block px-3 py-2 text-sm hover:bg-white/10';
    anchor.href = href;
    anchor.textContent = label;
    item.append(anchor);
    list.append(item);
  }
  async function suggest() {
    close();
    const request = version;
    const query = normalize(input.value);
    if (!query) return;
    let rows;
    try { rows = await searchIndex(mode); } catch { return; }
    if (request !== version) return;
    list.replaceChildren();
    for (const [title, note, href, terms] of rows) {
      if (terms.includes(query)) link(note ? title + ' · ' + note : title, href);
      if (list.childElementCount === 8) break;
    }
    if (list.childElementCount) {
      link(mode === 'brands' ? 'Все производители в каталоге →' : 'Все модели в каталоге →', resultsUrl());
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }
  }
  modes.forEach((button, index) => button.addEventListener('click', () => {
    mode = index ? 'models' : 'brands';
    modes.forEach(b => {
      b.setAttribute('aria-pressed', String(b === button));
      b.classList.toggle('bg-white/20', b === button);
      b.classList.toggle('bg-white/5', b !== button);
    });
    input.placeholder = index ? 'Найти модель' : 'Найти производителя — например, Теплофор или Bosch';
    input.setAttribute('aria-label', index ? 'Поиск модели' : 'Поиск производителя');
    input.focus();
    suggest();
  }));
  input.addEventListener('input', suggest);
  input.addEventListener('focus', suggest);
  form.parentElement.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      close();
      input.blur();
    }
  });
  document.addEventListener('pointerdown', event => { if (!form.parentElement.contains(event.target)) close(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (input.value.trim()) location.assign(resultsUrl());
  });
}
document.querySelectorAll('form[role="search"]').forEach(bindSearch);

function hasSavedConfiguration() {
  try {
    return Boolean(localStorage.getItem('kotly.pro.configuration.v5') || localStorage.getItem('kotly.pro.configuration.v4'));
  } catch { return false; }
}

function bindLead(form) {
  const button = form.querySelector('[type="submit"]');
  const feedback = document.createElement('p');
  feedback.className = 'sm:col-span-2';
  feedback.setAttribute('role', 'status');
  form.append(feedback);
  let previous, submissionId;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    feedback.textContent = '';
    try {
      const payload = Object.fromEntries(new FormData(form));
      delete payload.submission_id;
      payload.page_url = location.href;
      payload.consent = form.elements.consent.checked;
      const fingerprint = JSON.stringify(payload);
      if (fingerprint !== previous) submissionId = crypto.randomUUID();
      previous = fingerprint;
      payload.submission_id = submissionId;
      let request = {url: '/api/v1/leads.php', payload};
      if (hasSavedConfiguration()) {
        const {augmentLeadPayload} = await import('/assets/configuration-stage07/submission.js');
        request = augmentLeadPayload(payload);
      }
      const response = await fetch(request.url, {method:'POST', headers:{'Content-Type':'application/json',Accept:'application/json'}, body:JSON.stringify(request.payload)});
      const result = await response.json();
      if (!response.ok || !result.lead_id) {
        feedback.textContent = [result.message || 'Не удалось сохранить обращение', ...Object.values(result.errors || {})].join(' ');
        return;
      }
      feedback.textContent = 'Обращение ' + result.lead_id + ' принято. ' + (result.delivery === 'sent' ? 'Запрос отправлен.' : 'Запрос сохранён в очереди отправки.');
      form.replaceWith(feedback);
    } catch {
      feedback.textContent = 'Нет ответа сервера. Поля сохранены, можно отправить ещё раз.';
    } finally { button.disabled = false; }
  });
}
const form = document.querySelector('main form');
const template = form.cloneNode(true);
bindLead(form);
document.querySelector('.kp6-contact-trigger').addEventListener('click', () => {
  const dialog = document.createElement('dialog');
  dialog.className = 'kp6-contact-dialog fixed inset-x-3 top-8 mx-auto max-w-lg overflow-y-auto rounded-3xl border border-line bg-surface p-5 shadow-xl';
  dialog.setAttribute('aria-labelledby','contact-dialog-title');
  dialog.innerHTML = '<h2 id="contact-dialog-title" class="font-display text-3xl font-extrabold">Получить готовое решение</h2><p class="mt-2 text-sm text-muted">Оператор справочника разберёт задачу по открытым данным. Это инженерная консультация, не заказ и не покупка.</p>';
  const copy = template.cloneNode(true);
  copy.classList.add('mt-4');
  copy.elements.comment.value = 'Запрос готового решения.';
  copy.querySelector('[type="submit"]').textContent = 'Получить готовое решение';
  bindLead(copy);
  const close = document.createElement('button');
  close.className = 'mt-3 text-sm underline';
  close.textContent = 'Закрыть';
  close.onclick = () => dialog.close();
  dialog.append(copy,close);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  dialog.addEventListener('click', e => { if (e.target === dialog && !dialog.matches(':hover')) dialog.close(); });
  dialog.showModal();
  copy.elements.name.focus();
});

const menuButton = document.querySelector('header [aria-controls="kp6-main-menu"]');
menuButton.addEventListener('click', () => {
  const existing = document.getElementById('kp6-main-menu');
  menuButton.setAttribute('aria-expanded', String(!existing));
  menuButton.setAttribute('aria-label', existing ? 'Открыть меню' : 'Закрыть меню');
  if (existing) { existing.remove(); return; }
  const menu = document.querySelector('header nav').cloneNode(true);
  menu.id = 'kp6-main-menu';
  menu.className = 'px-4 py-3';
  menu.setAttribute('aria-label','Мобильное меню');
  menuButton.closest('header').append(menu);
});
