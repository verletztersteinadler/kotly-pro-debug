/**
 * Stage 5 bridge between the retained five-step wizard and the shared equipment
 * draft. Dependencies are injected: import/evaluation has no DOM/storage side
 * effects, and the server-rendered initial tree stays the original empty form.
 */
export const WIZARD_STORAGE_KEY = 'kotly.pro.wizard.v5';
export const PREVIOUS_WIZARD_STORAGE_KEY = 'kotly.pro.wizard.v4';
export const WIZARD_SCHEMA_VERSION = 5;
export const WIZARD_FUELS = Object.freeze([
  { id: 'gas', title: 'Газ' }, { id: 'lpg', title: 'Сжиженный газ' },
  { id: 'diesel', title: 'Дизельное' }, { id: 'furnace', title: 'Котельно-печное' },
  { id: 'heavy', title: 'Тяжёлое жидкое' }, { id: 'solid', title: 'Твёрдое' },
  { id: 'pellets', title: 'Пеллеты' }, { id: 'electric', title: 'Электричество' },
]);
const GROUP_LABELS = {
  network: 'вода тепловой сети', circulation: 'котловая вода', makeup: 'подпиточная вода',
  feedwater: 'питательная вода', condensate: 'конденсат', 'thermal-oil': 'термомасло',
  fuel: 'жидкое топливо', dosing: 'химический реагент', drainage: 'дренажная вода', booster: 'водопроводная вода',
};
const GROUP_MODE = { network: 'water', circulation: 'water', makeup: 'water', feedwater: 'steam', condensate: 'steam' };
const SYSTEM_IDS = new Set(['fuel-supply', 'circulation', 'heat-exchanger', 'makeup', 'feedwater', 'deaerator', 'condensate', 'blowdown', 'treatment', 'economizer', 'flues', 'ventilation', 'electrical', 'automation', 'scada', 'metering', 'environment', 'reserve-power', 'fire', 'thermal-circulation', 'thermal-expansion', 'thermal-fluid']);
const PURPOSES = new Set(['Отопление и вентиляция', 'Горячее водоснабжение', 'Технологическое тепло', 'Технологический пар', 'Резерв существующего объекта']);
const RESERVES = ['none', 'n-plus-one', ...Array.from({ length: 10 }, (_, i) => `reserve-${i + 2}`)];
const RAW_ENUMS = {
  medium: ['unspecified', 'water', 'water-glycol', 'steam', 'thermal-oil'], pressureReference: ['unspecified', 'gauge', 'absolute'],
  mode: ['water', 'steam', 'oil'], powerUnit: ['MW', 'kW'], steamUnit: ['t/h', 'kg/h', 'kg/s'],
  operation: ['continuous', 'seasonal', 'variable'], tempUnit: ['C', 'K'],
  steamCondition: ['unknown', 'saturated', 'superheated'], pressureUnit: ['bar', 'MPa', 'kPa'],
  circuit: ['to-decide', 'direct', 'independent', 'separator'], waterCircuit: ['unspecified', 'closed', 'open'],
  heatReserve: RESERVES, steamReserve: RESERVES,
  mainFuel: ['', 'gas', 'lpg', 'diesel', 'furnace', 'heavy', 'solid', 'pellets', 'electric'],
  alternateFuel: ['', 'gas', 'lpg', 'diesel', 'furnace', 'heavy', 'solid', 'pellets', 'electric'],
  placement: ['modular', 'standalone', 'built-in', 'mobile', 'existing'], automation: ['to-decide', 'local', 'dispatch'],
};
const RAW_TEXT = ['glycolPercent', 'object', 'location', 'heating', 'dhw', 'process', 'steam', 'supply', 'returnWater', 'steamTemperature', 'condensate', 'waterPressure', 'steamPressure', 'notes', 'preferredWater', 'preferredSteam'];
const PUMP_TEXT = ['fluid', 'totalFlow', 'headM', 'tempC', 'pressureMPa', 'densityKgM3', 'viscosityMm2S', 'npshaM', 'comments'];
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const string = (value, max = 100) => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max) : '';
const integer = (value, min, max, fallback) => Number.isInteger(value) && value >= min && value <= max ? value : fallback;
const clone = value => JSON.parse(JSON.stringify(value));
const stamp = value => JSON.stringify(value);
const num = value => value == null || !Number.isFinite(value) ? '' : String(Number(value.toFixed(10)));

export function reserveCount(value) {
  if (value === 'none') return 0;
  if (value === 'n-plus-one') return 1;
  const match = /^reserve-(\d+)$/.exec(String(value));
  return match ? integer(Number(match[1]), 2, 11, null) : null;
}
function reserveValue(value) { return value === 0 ? 'none' : value === 1 ? 'n-plus-one' : Number.isInteger(value) && value >= 2 && value <= 11 ? `reserve-${value}` : 'none'; }
function group(role, id) {
  return { id, role, fluid: GROUP_LABELS[role], totalFlow: '', flowUnit: 'm3/h', headM: '', dutyUnits: 1, standbyUnits: 1,
    tempC: '', pressureMPa: '', densityKgM3: '', viscosityMm2S: '', npshaM: '', control: 'unknown', frequency: '50', comments: '' };
}
export function migratePumpGroups(groups, mode) {
  // Preserve inactive groups so switching mode never erases entered working points.
  const current = [...groups];
  const required = mode === 'steam' ? ['feedwater', 'condensate'] : mode === 'oil' ? ['thermal-oil'] : ['network', 'makeup'];
  const roles = new Set(current.map(item => item.role));
  let serial = Math.max(0, ...groups.map(item => Number(/^pump-(\d+)$/.exec(item.id)?.[1]) || 0));
  return [...current, ...required.filter(role => !roles.has(role)).map(role => group(role, `pump-${++serial}`))];
}

/** Preserve inactive working points and allocate pump IDs against every mode. */
export function mergePumpGroups(current, next, activeRoles) {
  const active = activeRoles instanceof Set ? activeRoles : new Set(activeRoles || []);
  const inactive = current.filter(group => !active.has(group.role));
  const seen = new Set(inactive.map(group => group.id));
  let serial = Math.max(0, ...[...current, ...next].map(group => Number(/^pump-(\d+)$/.exec(group.id)?.[1]) || 0));
  const incoming = next.map(group => {
    let id = /^pump-\d+$/.test(group.id) ? group.id : '';
    if (!id || seen.has(id)) { do { id = `pump-${++serial}`; } while (seen.has(id)); }
    seen.add(id); return id === group.id ? group : { ...group, id };
  });
  return [...inactive, ...incoming];
}

/** Allowlist only wizard fields; contacts/consent are never persisted here. */
export function sanitizeWizardRecord(value, defaults, defaultPumps) {
  const src = object(value), rawSource = object(src.raw), raw = clone(defaults);
  raw.waterCircuit = raw.waterCircuit || 'unspecified';
  raw.medium = raw.medium || 'unspecified'; raw.pressureReference = raw.pressureReference || 'unspecified';
  raw.glycolPercent = raw.glycolPercent || '';
  for (const name of RAW_TEXT) {
    if (typeof rawSource[name] === 'string') raw[name] = string(rawSource[name], name === 'notes' ? 8000 : ['object', 'location'].includes(name) ? 500 : name.startsWith('preferred') ? 300 : 100);
  }
  for (const [name, options] of Object.entries(RAW_ENUMS)) if (options.includes(rawSource[name])) raw[name] = rawSource[name];
  for (const name of ['heatCount', 'steamCount']) raw[name] = integer(rawSource[name], 0, 12, raw[name]);
  for (const [name, allowed] of [['systems', SYSTEM_IDS], ['purposes', PURPOSES]]) {
    if (Array.isArray(rawSource[name])) raw[name] = [...new Set(rawSource[name].filter(item => allowed.has(item)))];
  }
  const seen = new Set();
  const pumps = Array.isArray(src.pumps) ? src.pumps.slice(0, 24).flatMap((value, i) => {
    const p = object(value);
    if (!Object.hasOwn(GROUP_LABELS, p.role)) return [];
    let id = /^pump-\d+$/.test(p.id) ? p.id : `pump-${i + 1}`;
    while (seen.has(id)) id = `pump-${Number(id.slice(5)) + 1}`;
    seen.add(id);
    const result = group(p.role, id);
    for (const field of PUMP_TEXT) if (typeof p[field] === 'string') result[field] = string(p[field], field === 'comments' ? 2000 : field === 'fluid' ? 300 : 100);
    result.dutyUnits = integer(p.dutyUnits, 1, 12, 1);
    result.standbyUnits = integer(p.standbyUnits, 0, 12, 1);
    if (['m3/h', 'l/s', 'm3/s'].includes(p.flowUnit)) result.flowUnit = p.flowUnit;
    if (['unknown', 'fixed', 'vfd'].includes(p.control)) result.control = p.control;
    if (['', '50', '60'].includes(p.frequency)) result.frequency = p.frequency;
    return [result];
  }) : clone(defaultPumps);
  return { schemaVersion: WIZARD_SCHEMA_VERSION, raw, pumps,
    step: integer(src.step, 0, 4, 0), highestStep: integer(src.highestStep, 0, 4, 0) };
}
export function readWizard(storage, defaults, defaultPumps) {
  const empty = sanitizeWizardRecord({}, defaults, defaultPumps);
  try {
    const currentText = storage?.getItem(WIZARD_STORAGE_KEY);
    const text = currentText == null ? storage?.getItem(PREVIOUS_WIZARD_STORAGE_KEY) : currentText;
    const previous = currentText == null && !!text;
    if (!text) return { record: empty, status: 'empty', message: '' };
    if (text.length > 180000) throw new Error('Wizard draft is too large');
    const raw = JSON.parse(text);
    if (raw?.schemaVersion !== (previous ? 4 : WIZARD_SCHEMA_VERSION)) throw new Error('Unsupported wizard draft');
    return { record: sanitizeWizardRecord(raw, defaults, defaultPumps), status: previous ? 'migrated' : 'loaded', message: previous ? 'Вводные прошлого этапа перенесены. Проверьте новые поля теплоносителя и отсчёта давления.' : '' };
  } catch {
    return { record: empty, status: 'invalid', message: 'Сохранённые вводные конструктора не удалось прочитать. Можно заполнить их заново.' };
  }
}
export function writeWizard(storage, record, defaults, defaultPumps) {
  const safe = sanitizeWizardRecord(record, defaults, defaultPumps);
  try {
    if (!storage) throw new Error('Storage is unavailable');
    storage.setItem(WIZARD_STORAGE_KEY, stamp(safe));
    return { saved: true, record: safe, message: '' };
  } catch { return { saved: false, record: safe, message: 'Браузер не сохранил подробные вводные. Текущий подбор продолжает работать; скачайте ТЗ перед закрытием страницы.' }; }
}

export function wizardToInputPatch(raw, core, { preserveLoadUnit = false } = {}) {
  const kind = ['water', 'steam', 'oil'].includes(raw.mode) ? raw.mode : 'water';
  const values = ['heating', 'dhw', 'process'].map(name => raw[name]?.trim() ? core.parseNumber(raw[name], { min: 0 }) : 0);
  const heat = values.some(value => value === null) ? null : values.reduce((a, b) => a + b, 0) * (raw.powerUnit === 'MW' ? 1000 : 1);
  const steam = core.normalizeLoad(raw.steam, raw.steamUnit, 'steam').normalizedValue;
  const pressure = core.normalizePressure(kind === 'steam' ? raw.steamPressure : raw.waterPressure, raw.pressureUnit);
  const unit = kind === 'steam' ? raw.steamUnit : raw.powerUnit;
  const factor = { kW: 1, MW: 1000, 'kg/h': 1, 't/h': 1000, 'kg/s': 3600 }[unit];
  const baseLoad = kind === 'steam' ? steam : heat > 0 ? heat : null;
  return { kind, loadValue: preserveLoadUnit && baseLoad != null ? baseLoad / factor : baseLoad,
    loadUnit: preserveLoadUnit ? unit : kind === 'steam' ? 'kg/h' : 'kW',
    fuel: raw.mainFuel, reserveFuel: raw.alternateFuel,
    medium: raw.medium || (kind === 'steam' ? 'steam' : kind === 'oil' ? 'thermal-oil' : 'unspecified'),
    pressureReference: raw.pressureReference || 'unspecified',
    steamCondition: kind === 'steam' && ['saturated', 'superheated'].includes(raw.steamCondition) ? raw.steamCondition : 'unspecified',
    glycolPercent: core.parseNumber(raw.glycolPercent, { min: 0, max: 100 }),
    supplyC: kind === 'steam' ? raw.steamCondition === 'superheated' ? core.normalizeTemperature(raw.steamTemperature, raw.tempUnit) : null : core.normalizeTemperature(raw.supply, raw.tempUnit),
    returnC: kind === 'steam' ? null : core.normalizeTemperature(raw.returnWater, raw.tempUnit), pressureBar: pressure,
    circuit: raw.waterCircuit || 'unspecified', dhw: kind !== 'steam' && ((raw.purposes || []).includes('Горячее водоснабжение') || (core.parseNumber(raw.dhw) || 0) > 0),
    boilerCount: kind === 'steam' ? raw.steamCount : raw.heatCount,
    reserveBoilers: reserveCount(kind === 'steam' ? raw.steamReserve : raw.heatReserve),
    mounting: { modular: 'block', standalone: 'separate', 'built-in': 'builtin', mobile: 'mobile', existing: 'reconstruction' }[raw.placement] || 'block',
    operation: { continuous: 'year_round', seasonal: 'seasonal', variable: 'peak' }[raw.operation] || 'year_round',
    hydraulic: { 'to-decide': 'unspecified', direct: 'dependent', independent: 'exchanger', separator: 'separator' }[raw.circuit] || 'unspecified' };
}

/** Preserve a pre-existing physical load split, converting every field if the
 * shared selector changed units. An incoming mapping must not echo a new draft. */
export function wizardFromDraft(raw, draft, core, data = null) {
  const next = { ...raw, purposes: [...(raw.purposes || [])] }, input = draft.inputs;
  const old = wizardToInputPatch(raw, core);
  const load = core.normalizeLoad(input.loadValue, input.loadUnit, input.kind).normalizedValue;
  const sameKind = input.kind === old.kind;
  const sameLoad = sameKind && (load === old.loadValue || (load != null && old.loadValue != null && Math.abs(load - old.loadValue) < Math.max(1e-6, Math.abs(load) * 1e-9)));
  let note = '';
  next.mode = input.kind;
  next.medium = input.medium || 'unspecified'; next.pressureReference = input.pressureReference || 'unspecified';
  next.glycolPercent = num(input.glycolPercent);
  next.mainFuel = input.fuel || ''; next.alternateFuel = input.reserveFuel || '';
  next.waterCircuit = input.circuit;
  next.circuit = { unspecified: 'to-decide', dependent: 'direct', exchanger: 'independent', separator: 'separator' }[input.hydraulic] || 'to-decide';
  next.placement = { block: 'modular', separate: 'standalone', builtin: 'built-in', mobile: 'mobile', reconstruction: 'existing' }[input.mounting] || 'modular';
  next.operation = { year_round: 'continuous', seasonal: 'seasonal', peak: 'variable' }[input.operation] || 'continuous';
  if (data) {
    const selected = core.getModelContext(draft.primary?.modelId, data);
    const key = selected ? `${selected.model.slug}/${selected.model.seriesId}` : '';
    next.preferredWater = selected?.kind === 'water' ? key : '';
    next.preferredSteam = selected?.kind === 'steam' ? key : '';
  }
  const temperatureValue = value => num(value == null ? null : raw.tempUnit === 'K' ? value + 273.15 : value);
  const pressureValue = value => num(value == null ? null : raw.pressureUnit === 'MPa' ? value / 10 : raw.pressureUnit === 'kPa' ? value * 100 : value);
  if (input.kind === 'steam') {
    next.steamUnit = input.loadUnit;
    next.steamCount = input.boilerCount ?? 0; next.steamReserve = reserveValue(input.reserveBoilers);
    next.steamPressure = pressureValue(input.pressureBar);
    if (!sameLoad || raw.steamUnit !== next.steamUnit) next.steam = num(load == null ? null : next.steamUnit === 't/h' ? load / 1000 : next.steamUnit === 'kg/s' ? load / 3600 : load);
    next.steamCondition = ['saturated', 'superheated'].includes(input.steamCondition) ? input.steamCondition : 'unknown';
    next.steamTemperature = temperatureValue(input.supplyC);
  } else {
    next.powerUnit = input.loadUnit;
    next.heatCount = input.boilerCount ?? 0; next.heatReserve = reserveValue(input.reserveBoilers);
    next.waterPressure = pressureValue(input.pressureBar);
    next.supply = temperatureValue(input.supplyC); next.returnWater = temperatureValue(input.returnC);
    if (!sameLoad) {
      const amount = num(load == null ? null : next.powerUnit === 'MW' ? load / 1000 : load);
      next.heating = input.kind === 'water' ? amount : ''; next.process = input.kind === 'oil' ? amount : ''; next.dhw = '';
      if (load != null && old.loadValue != null && old.loadValue > 0) note = 'Общая нагрузка изменена в подборе комплектации. Она перенесена в основное поле нагрузки; уточните распределение по потребителям на шаге 1.';
    } else if (raw.powerUnit !== next.powerUnit) {
      const factor = (raw.powerUnit === 'MW' ? 1000 : 1) / (next.powerUnit === 'MW' ? 1000 : 1);
      for (const field of ['heating', 'dhw', 'process']) {
        const value = core.parseNumber(raw[field], { min: 0 });
        next[field] = value == null ? raw[field] : num(value * factor);
      }
    }
    if (input.dhw && !next.purposes.includes('Горячее водоснабжение')) next.purposes.push('Горячее водоснабжение');
    if (!input.dhw) next.purposes = next.purposes.filter(value => value !== 'Горячее водоснабжение');
  }
  return { raw: next, note };
}

const commonStamp = draft => stamp({ inputs: draft.inputs, primary: draft.primary });
function meaningful(draft) {
  return !!draft.primary || !!Object.keys(draft.components || {}).length || !!draft.sourceRequests?.length || !!draft.notes
    || draft.inputs.loadValue != null || !!draft.inputs.fuel || !!draft.inputs.reserveFuel;
}

export function createConstructorBridge({ React, h, core, data, store,
  storageFactory = () => typeof window === 'undefined' ? null : window.localStorage,
  eventTarget = () => typeof window === 'undefined' ? null : window }) {
  function useConstructorBridge({ raw, setRaw, pumps, setPumps, defaults, defaultPumps, step, setStep, highestStep, setHighestStep }) {
    const [shared] = store.useSharedDraft(React);
    const [notice, setNotice] = React.useState('');
    const control = React.useRef({ initialized: false, awaiting: null, written: null, common: null, projected: null });
    const storage = () => { try { return storageFactory(); } catch { return null; } };
    const snapshot = () => sanitizeWizardRecord({ raw, pumps, step, highestStep }, defaults, defaultPumps);
    const bodyStamp = record => stamp({ raw: record.raw, pumps: record.pumps });
    const inputProjection = value => wizardToInputPatch(value, core, { preserveLoadUnit: true });
    React.useEffect(() => {
      const gate = control.current;
      const fresh = store.getDraft();
      if (!gate.initialized) {
        const saved = readWizard(storage(), defaults, defaultPumps);
        let restored = saved.record;
        const state = store.getStorageState?.();
        const preferShared = meaningful(fresh) || ['loaded', 'migrated', 'saved'].includes(state?.status);
        if (preferShared) {
          const mapped = wizardFromDraft(restored.raw, fresh, core, data);
          restored = { ...restored, raw: mapped.raw, pumps: migratePumpGroups(restored.pumps, mapped.raw.mode) };
          if (mapped.note) setNotice(mapped.note);
        }
        if (saved.message) setNotice(saved.message);
        gate.initialized = true; gate.common = commonStamp(fresh); gate.awaiting = bodyStamp(restored);
        // Shared input is authoritative on restore. This is a reflection, not a
        // local edit: do not reserialize it into canonical kW/kg/h on the next render.
        gate.projected = preferShared ? inputProjection(restored.raw) : null;
        setRaw(restored.raw); setPumps(restored.pumps);
        setStep?.(restored.step); setHighestStep?.(Math.max(restored.step, restored.highestStep));
        return;
      }
      const current = snapshot();
      if (gate.awaiting) {
        if (bodyStamp(current) !== gate.awaiting) return;
        gate.awaiting = null;
      }
      const common = commonStamp(fresh);
      if (gate.common !== common) {
        const mapped = wizardFromDraft(raw, fresh, core, data);
        const next = { ...current, raw: mapped.raw, pumps: raw.mode === mapped.raw.mode ? pumps : migratePumpGroups(pumps, mapped.raw.mode) };
        gate.common = common;
        gate.projected = inputProjection(next.raw);
        if (mapped.note) setNotice(mapped.note);
        if (bodyStamp(next) !== bodyStamp(current)) {
          gate.awaiting = bodyStamp(next); setRaw(next.raw); setPumps(next.pumps); return;
        }
      }
      const complete = stamp(current);
      const projected = inputProjection(raw);
      const changed = gate.projected == null ? projected : Object.fromEntries(Object.entries(projected)
        .filter(([key, value]) => !Object.is(value, gate.projected[key])));
      if (Object.hasOwn(changed, 'kind') || Object.hasOwn(changed, 'loadUnit')) {
        changed.loadUnit = projected.loadUnit; changed.loadValue = projected.loadValue;
      }
      if (Object.keys(changed).length) {
        const next = core.updateInputs(fresh, changed, data);
        gate.common = commonStamp(next);
        store.updateDraft(next);
      }
      gate.projected = projected;
      if (gate.written !== complete) {
        const result = writeWizard(storage(), current, defaults, defaultPumps);
        if (!result.saved) setNotice(result.message);
        gate.written = complete;
      }
    }, [raw, pumps, step, highestStep, shared]);
    React.useEffect(() => {
      const target = eventTarget();
      if (!target?.addEventListener) return;
      const reset = () => {
        try { storage()?.removeItem(WIZARD_STORAGE_KEY); storage()?.removeItem(PREVIOUS_WIZARD_STORAGE_KEY); } catch {}
        const fresh = sanitizeWizardRecord({}, defaults, defaultPumps);
        control.current = { initialized: true, awaiting: stamp({ raw: fresh.raw, pumps: fresh.pumps }), written: null, common: commonStamp(store.getDraft()), projected: null };
        setRaw(fresh.raw); setPumps(fresh.pumps); setStep?.(0); setHighestStep?.(0); setNotice('Подбор и подробные вводные конструктора очищены.');
      };
      target.addEventListener('kotly:configuration-reset', reset);
      return () => target.removeEventListener('kotly:configuration-reset', reset);
    }, []);
    return { notice };
  }
  function CircuitFields({ value, onChange }) {
    return h('label', { className: 'mt-4 grid min-w-0 content-start gap-1 text-sm font-semibold' }, 'Тип контура',
      h('select', { value: value || 'unspecified', onChange: event => onChange(event.target.value), className: 'h-11 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-sm text-ink' },
        [['unspecified', 'Определить проектом'], ['closed', 'Закрытый контур'], ['open', 'Открытый контур']].map(([value, label]) => h('option', { value, key: value }, label))),
      h('small', { className: 'text-xs font-normal text-muted' }, 'Тип контура и способ гидравлического присоединения задаются отдельно.'));
  }
  function selectSuggested(candidate, deselect = false) {
    const candidates = data.models.filter(row => row.slug === candidate.slug && row.seriesId === candidate.series.id
      && !core.getModelContext(row.id, data)?.requiresEditorialReview);
    const sizeId = candidate.closestPublishedSize?.sizeId;
    const row = (sizeId ? candidates.find(item => item.sizeId === sizeId) : null)
      || candidates.find(item => item.recordType === 'series');
    store.updateDraft(current => {
      if (deselect) {
        const context = core.getModelContext(current.primary?.modelId, data);
        return context?.model.slug === candidate.slug && context?.model.seriesId === candidate.series.id
          ? core.removePrimary(current, data) : current;
      }
      return row ? core.selectPrimary(current, row.id, data, { quantity: current.inputs.boilerCount ?? 1 })
        : core.selectPrimaryManufacturer(current, candidate.slug, data, { quantity: current.inputs.boilerCount ?? 1 });
    });
  }
  function preferredEquipment() {
    const primary = core.getSelectionRows(store.getDraft(), data).find(row => row.slot === 'boiler');
    if (!primary) return [];
    const label = primary.selectionType === 'manufacturer'
      ? `${primary.manufacturerName} — предпочтение производителя, модель уточнить`
      : `${primary.name} — ${primary.selectionType === 'series' ? 'серия, типоразмер уточнить' : 'модель'}, ${primary.quantity} шт.`;
    return [label];
  }
  return { useConstructorBridge, CircuitFields, selectSuggested, preferredEquipment, fuels: WIZARD_FUELS };
}
