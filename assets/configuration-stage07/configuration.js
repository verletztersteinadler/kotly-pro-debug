import {dgMetrics} from '/assets/diesel-generator-stage12.js';
import {gpMetrics} from '/assets/gas-generator-stage11.js';
import {hxMetrics} from '/assets/heat-exchanger-stage10.js';
/**
 * KOTLY.PRO shared configuration, stage 5.
 *
 * The persistent draft contains catalogue IDs and user inputs only. Catalogue
 * labels, technical values and links are resolved from the current snapshot.
 * This module does not certify compatibility, derive pumps/tanks from boiler
 * power, infer prices, send requests or access globals at import time.
 */
export const SCHEMA_VERSION = 5;
export const CONFIG_STORAGE_KEY = 'kotly.pro.configuration.v5';
export const PREVIOUS_CONFIG_STORAGE_KEY = 'kotly.pro.configuration.v4';
export const CONFIG_CHANGE_EVENT = 'kotly:configuration-change';

// Additional editorial records identified in the immutable stage-3 metadata
// audit. Their source rows and URLs remain intact. This explicit registry is
// separate from the six records already flagged in verificationStatus.
// Source: audit/metadata/final/catalogue-editorial-flags.json.
export const ADDITIONAL_EDITORIAL_REVIEW_IDS = Object.freeze([
  '1898a2cd89', '572ed9d207', '7f89652e38',
  'ac75559c57', 'ba11e35f10', 'f4ecb8822e',
]);
const additionalEditorialReview = new Set(ADDITIONAL_EDITORIAL_REVIEW_IDS);

export const COMPONENT_SLOTS = Object.freeze([
  { id: 'burner', label: 'Горелка' },
  { id: 'pump', label: 'Насосная группа' },
  { id: 'expansion', label: 'Расширительный бак' },
  { id: 'heat-exchanger', label: 'Теплообменник' },
  { id: 'water-treatment', label: 'Водоподготовка' },
  { id: 'automation', label: 'Автоматика и КИП' },
  { id: 'valves', label: 'Арматура и безопасность' },
  { id: 'gas-regulation', label: 'Газорегуляторное оборудование' },
  { id: 'chimney', label: 'Дымовая труба и газоходы' },
  { id: 'steam-condensate', label: 'Пароконденсатное оборудование' },
  { id: 'pressure-maintenance', label: 'Поддержание давления' },
  { id: 'diesel-generator', label: 'Резервная дизельная электростанция' },
  { id: 'gas-generator', label: 'Газопоршневая электростанция' },
]);
const SLOT_IDS = new Set(COMPONENT_SLOTS.map(s => s.id));
const FUELS = new Set(['gas', 'lpg', 'diesel', 'furnace', 'heavy', 'solid', 'pellets', 'electric']);
const KINDS = new Set(['water', 'steam', 'oil']);
const LOAD_UNITS = { water: ['kW', 'MW'], oil: ['kW', 'MW'], steam: ['kg/h', 't/h', 'kg/s'] };
const KIND_LABELS = { water: 'Водогрейная', steam: 'Паровая', oil: 'Термомасляная' };
const FUEL_LABELS = { gas: 'Газ', lpg: 'Сжиженный газ', diesel: 'Дизельное', furnace: 'Котельно-печное', heavy: 'Тяжёлое жидкое', solid: 'Твёрдое', pellets: 'Пеллеты', electric: 'Электричество' };
const MEDIUM_LABELS = { unspecified: 'Уточнить', water: 'Вода', 'water-glycol': 'Водно-гликолевая смесь', steam: 'Пар', 'thermal-oil': 'Термомасло' };
const PRESSURE_REFERENCE_LABELS = { unspecified: 'Вид давления уточнить', gauge: 'Избыточное', absolute: 'Абсолютное' };
const STEAM_CONDITION_LABELS = { unspecified: 'Состояние пара уточнить', saturated: 'Насыщенный', superheated: 'Перегретый' };
const CIRCUIT_LABELS = { unspecified: 'Определить проектом', open: 'Открытая система', closed: 'Закрытая система' };
const HYDRAULIC_LABELS = { unspecified: 'Определить проектом', dependent: 'Зависимое присоединение', exchanger: 'Через теплообменник', separator: 'С гидравлическим разделителем' };
const MOUNTING_LABELS = { block: 'Блочно-модульная', separate: 'Отдельно стоящая', builtin: 'Встроенная / пристроенная', mobile: 'Передвижная', reconstruction: 'Реконструкция' };
const OPERATION_LABELS = { year_round: 'Круглогодично', seasonal: 'Сезонно', peak: 'Переменная / пиковая нагрузка' };
const cache = new WeakMap();
const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
const object = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const enumValue = (v, values, fallback) => values.includes(v) ? v : fallback;
const idString = v => typeof v === 'string' ? v.trim().slice(0, 160) : '';
const plainText = (v, max = 2000) => typeof v === 'string'
  ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max) : '';
const finite = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const display = v => v === null || v === undefined || v === '' ? 'уточнить' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(v);

/** Comma decimals and grouping spaces accepted; ambiguous punctuation rejected. */
export function parseNumber(value, { min = -Infinity, max = Infinity, integer = false } = {}) {
  if (value === null || value === undefined || value === '') return null;
  const input = typeof value === 'number' ? value : typeof value === 'string'
    ? value.trim().replace(/[\s\u00a0\u202f]/g, '').replace(',', '.') : NaN;
  if (typeof input === 'string' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(input)) return null;
  const n = Number(input);
  return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)) ? n : null;
}

export function normalizeLoad(value, unit, kind = 'water') {
  const validKind = KINDS.has(kind);
  const validUnit = validKind && LOAD_UNITS[kind].includes(unit);
  const n = parseNumber(value, { min: 0 });
  const factor = { kW: 1, MW: 1000, 'kg/h': 1, 't/h': 1000, 'kg/s': 3600 }[unit];
  const normalizedValue = validUnit && n !== null ? n * factor : null;
  return {
    value: n, unit, kind, normalizedValue: Number.isFinite(normalizedValue) ? normalizedValue : null,
    baseUnit: kind === 'steam' ? 'kg/h' : 'kW',
    valid: validUnit && n !== null && n > 0 && Number.isFinite(normalizedValue),
    reason: !validUnit ? 'unit_kind_mismatch' : n === null || n <= 0 ? 'positive_load_required' : null,
  };
}

export function normalizePressure(value, unit = 'bar') {
  const n = parseNumber(value, { min: 0 });
  const factor = { bar: 1, MPa: 10, kPa: 0.01 }[unit];
  return n !== null && factor !== undefined && Number.isFinite(n * factor) ? n * factor : null;
}

export function normalizeTemperature(value, unit = 'C') {
  const n = parseNumber(value);
  if (n === null || !['C', 'K'].includes(unit) || unit === 'K' && n < 0) return null;
  const c = unit === 'K' ? n - 273.15 : n;
  return c >= -273.15 ? c : null;
}

function neutralCompare(a, b) {
  const ar = (a.countryCodes || []).includes('ru') || a.region === 'ru';
  const br = (b.countryCodes || []).includes('ru') || b.region === 'ru';
  return Number(br) - Number(ar) || collator.compare(a.title || a.name || '', b.title || b.name || '') || collator.compare(a.slug || '', b.slug || '');
}

export function sortManufacturerChoices(rows) { return [...rows].sort(neutralCompare); }

function primaryKind(categoryId, category) {
  if (['water', 'hw115', 'hw170', 'block'].includes(categoryId)) return 'water';
  if (categoryId === 'steam') return 'steam';
  if (categoryId === 'oil') return 'oil';
  const c = String(category || '').toLowerCase();
  if (/термомасл/.test(c)) return 'oil';
  if (/паровой|паровые/.test(c)) return 'steam';
  if (/водогрей|перегретой воде|до 115|свыше 115|котловые блоки|^water$/.test(c)) return 'water';
  return null;
}

function resolveContext(model, index) {
  const manufacturer = index.manufacturers.get(model.slug) || null;
  const series = index.series.get(`${model.slug}\u0000${model.seriesId}`) || null;
  const categoryId = series?.categoryId || model.categoryId || null;
  const kind = primaryKind(categoryId, model.category);
  let slot = null;
  if (kind) slot = 'boiler';
  else if (SLOT_IDS.has(categoryId)) slot = categoryId;
  else if (categoryId === 'air' || model.category === 'air') slot = 'air';
  else if (categoryId === 'auto' || model.category === 'Автоматика') {
    const isBurner = (manufacturer?.lines || [manufacturer?.line]).includes('burner')
      && /горел|burner/i.test(series?.kind || '');
    slot = isBurner ? 'burner' : 'automation';
  }
  const fuels = [...new Set((model.fuels || series?.fuels || []).filter(f => FUELS.has(f)))];
  return { model, manufacturer, series, categoryId, kind, slot, fuels,
    recordType: model.recordType === 'model' ? 'model' : 'series',
    requiresEditorialReview: model.verificationStatus === 'editorial_review_required' || additionalEditorialReview.has(model.id),
  };
}

/** Build once per immutable catalogue snapshot; every public API accepts this too. */
export function createCatalogIndex(catalog) {
  if (catalog?.__kotlyConfigurationIndex === true && catalog.models instanceof Map) return catalog;
  if (!catalog || typeof catalog !== 'object') throw new TypeError('Catalogue snapshot is required');
  if (cache.has(catalog)) return cache.get(catalog);
  const index = {
    __kotlyConfigurationIndex: true, catalog,
    manufacturers: new Map(), models: new Map(), series: new Map(), contexts: new Map(),
  };
  for (const row of catalog.manufacturers || []) if (row?.slug) index.manufacturers.set(row.slug, row);
  for (const row of catalog.models || []) if (row?.id && index.manufacturers.has(row.slug)) index.models.set(row.id, row);
  for (const group of catalog.seriesRegistry || []) for (const series of group.series || []) {
    index.series.set(`${group.slug}\u0000${series.id}`, series);
  }
  for (const model of index.models.values()) index.contexts.set(model.id, resolveContext(model, index));
  cache.set(catalog, index);
  return index;
}

export function getModelContext(modelOrId, catalog) {
  const index = createCatalogIndex(catalog);
  const id = typeof modelOrId === 'object' ? modelOrId?.id || modelOrId?.modelId : modelOrId;
  return index.contexts.get(idString(id)) || null;
}

export function getManufacturerChoices(catalog, slot) {
  const index = createCatalogIndex(catalog);
  if (slot !== 'boiler' && !SLOT_IDS.has(slot)) return [];
  const supported = new Set();
  for (const maker of index.manufacturers.values()) {
    if (maker.published !== false && (maker.lines || [maker.line]).includes(slot)) supported.add(maker.slug);
  }
  for (const c of index.contexts.values()) if (c.slot === slot && !c.requiresEditorialReview && c.manufacturer?.published !== false) supported.add(c.model.slug);
  return sortManufacturerChoices([...supported].map(slug => index.manufacturers.get(slug)).filter(Boolean));
}

export function getModelChoices(catalog, slot, manufacturerSlug = '', { fuel = '', concreteOnly = false, kind = '' } = {}) {
  const index = createCatalogIndex(catalog);
  const list = [...index.contexts.values()].filter(c => c.slot === slot && !c.requiresEditorialReview
    && (!manufacturerSlug || c.model.slug === manufacturerSlug)
    && (!concreteOnly || c.recordType === 'model') && (!kind || c.kind === kind)
    && (!fuel || !c.fuels.length || c.fuels.includes(fuel)));
  list.sort((a, b) => neutralCompare(a.manufacturer, b.manufacturer)
    || collator.compare(a.model.model || '', b.model.model || '') || collator.compare(a.model.id, b.model.id));
  return list.map(c => c.model);
}

/**
 * Comparable catalogue candidates, not interchangeable equipment.
 * Only the explicit scalar power/steam field of a concrete model is used.
 * A series maximum is never promoted to the nominal value of a model.
 */
export function findAnalogCandidates(modelId, catalog, { fuel = '', tolerance = 0.15 } = {}) {
  const index = createCatalogIndex(catalog), c = getModelContext(modelId, index);
  const acceptedTolerance = parseNumber(tolerance, { min: 0, max: 1 }) ?? 0.15;
  const result = { status: 'ok', reason: null, reference: null, tolerance: acceptedTolerance, range: null, total: 0, candidates: [] };
  const fail = (status, reason) => ({ ...result, status, reason });
  if (!c) return fail('reference_not_found', 'Исходная карточка отсутствует в текущем каталоге.');
  if (c.requiresEditorialReview) return fail('editorial_review_required', 'Исходная карточка требует сверки наименования и серии; автоматическое сравнение пока недоступно.');
  if (c.recordType !== 'model') return fail('specific_model_required', 'Для сравнения выберите конкретный типоразмер: диапазон серии не является номинальной мощностью модели.');
  if (c.slot !== 'boiler' || !c.kind) return fail('unsupported_kind', 'Это сравнение предназначено для конкретных водогрейных, паровых и термомасляных котлов.');
  const valueOf = context => finite(context.kind === 'steam' ? context.model.steam : context.model.power);
  const value = valueOf(c), unit = c.kind === 'steam' ? 'kg/h' : 'kW';
  if (value === null || value <= 0) return fail('nominal_unavailable', 'В карточке нет подтверждаемого отдельного значения номинальной производительности. Выберите типоразмер с опубликованным значением.');
  const referenceNotes = [];
  if (c.model.powerRangeKind === 'nominal_setting_range') referenceNotes.push('Для сравнения использовано опубликованное верхнее значение номинальной настройки корпуса. Диапазон настройки не равен диапазону модуляции горелки.');
  if (!c.fuels.length) referenceNotes.push('Топливо исходной модели не подтверждено в данных каталога.');
  const selectedFuel = FUELS.has(fuel) ? fuel : '';
  if (selectedFuel && c.fuels.length && !c.fuels.includes(selectedFuel)) referenceNotes.push(`Выбранное для поиска топливо «${FUEL_LABELS[selectedFuel]}» не указано у исходной модели.`);
  result.reference = { model: c.model, manufacturer: c.manufacturer, kind: c.kind, value, unit, notes: referenceNotes };
  result.range = { min: value - value * acceptedTolerance, max: value + value * acceptedTolerance };
  const boundaryEpsilon = Math.max(1, result.range.max) * Number.EPSILON * 8;
  for (const candidate of index.contexts.values()) {
    if (candidate.model.id === c.model.id || candidate.slot !== 'boiler' || candidate.kind !== c.kind
      || candidate.recordType !== 'model' || candidate.requiresEditorialReview || candidate.manufacturer?.published === false) continue;
    const candidateValue = valueOf(candidate);
    if (candidateValue === null || candidateValue <= 0 || candidateValue < result.range.min - boundaryEpsilon || candidateValue > result.range.max + boundaryEpsilon) continue;
    const notes = [];
    let fuelStatus = 'not_filtered';
    if (selectedFuel) {
      if (candidate.fuels.length && !candidate.fuels.includes(selectedFuel)) continue;
      fuelStatus = candidate.fuels.length ? 'match' : 'unknown';
    } else if (c.fuels.length && candidate.fuels.length) {
      if (!c.fuels.some(f => candidate.fuels.includes(f))) continue;
      fuelStatus = 'match';
    } else fuelStatus = 'unknown';
    if (fuelStatus === 'unknown') notes.push('Совпадение по топливу не подтверждено: в одной из карточек отсутствуют данные.');
    if (candidate.model.powerRangeKind === 'nominal_setting_range') notes.push('Сравнивается опубликованное верхнее значение номинальной настройки; нужное исполнение и настройку уточнить.');
    if (candidate.model.verificationStatus !== 'published_model_table_checked') notes.push('Полная паспортная проверка кандидата не подтверждена.');
    for (const [field, label, suffix] of [['pressure', 'Давление', 'бар'], ['tempMaxC', 'Температура', '°C']]) {
      const a = finite(c.model[field]), b = finite(candidate.model[field]);
      if (a === null || b === null) notes.push(`${label}: данных для сравнения недостаточно.`);
      else if (a !== b) notes.push(`${label} в карточках различается: исходная ${display(a)}, кандидат ${display(b)} ${suffix}; виды параметров и исполнения требуют сверки.`);
    }
    notes.push('Проверить размеры, топку и горелку, присоединения, рабочие режимы и комплектность. Совпадение производительности не подтверждает взаимозаменяемость.');
    result.candidates.push({ model: candidate.model, manufacturer: candidate.manufacturer, value: candidateValue, unit,
      difference: candidateValue - value, differencePercent: (candidateValue - value) / value * 100,
      fuelStatus, notes, engineeringReviewRequired: true });
  }
  result.candidates.sort((a, b) => neutralCompare(a.manufacturer, b.manufacturer)
    || collator.compare(a.model.model || '', b.model.model || '') || collator.compare(a.model.id, b.model.id));
  result.total = result.candidates.length;
  return result;
}

export function createDraft() {
  return { schemaVersion: SCHEMA_VERSION, primary: null,
    inputs: { kind: 'water', loadValue: null, loadUnit: 'kW', fuel: '', reserveFuel: '',
      supplyC: null, returnC: null, pressureBar: null, medium: 'unspecified', pressureReference: 'unspecified', steamCondition: 'unspecified', glycolPercent: null, circuit: 'unspecified', dhw: false,
      boilerCount: 1, reserveBoilers: 0, mounting: 'block', operation: 'year_round', hydraulic: 'unspecified' },
    components: {}, sourceRequests: [], priceOptions: [], referencePricing: {packageRowId:null}, notes: '',
  };
}

const quantity = (v, max = 100, fallback = 1) => v === undefined ? fallback : parseNumber(v, { min: 1, max, integer: true });
function supportsManufacturer(index, slug, slot) {
  const maker = index.manufacturers.get(slug);
  return !!maker && maker.published !== false && ((maker.lines || [maker.line]).includes(slot)
    || [...index.contexts.values()].some(c => c.model.slug === slug && c.slot === slot && !c.requiresEditorialReview));
}

/**
 * Sanitize unknown keys, stale IDs and strings loaded from localStorage.
 * Invalid entered numeric fields become null rather than plausible zero values.
 * A reserve >= boiler count is retained and flagged, never silently corrected.
 */
export function normalizeDraft(raw, catalog) {
  const index = createCatalogIndex(catalog);
  const r = object(raw), source = object(r.inputs), out = createDraft();
  const kind = KINDS.has(source.kind) ? source.kind : 'water';
  const unit = LOAD_UNITS[kind].includes(source.loadUnit) ? source.loadUnit : LOAD_UNITS[kind][0];
  const unitMismatch = own(source, 'loadUnit') && !LOAD_UNITS[kind].includes(source.loadUnit);
  const rawPrimary = object(r.primary), primary = index.contexts.get(idString(rawPrimary.modelId));
  const primaryMaker = !rawPrimary.modelId && supportsManufacturer(index, idString(rawPrimary.manufacturerSlug), 'boiler')
    ? index.manufacturers.get(idString(rawPrimary.manufacturerSlug)) : null;
  const storedQuantity = quantity(rawPrimary.quantity, 12);
  const count = own(source, 'boilerCount') ? quantity(source.boilerCount, 12, 1) : primary || primaryMaker ? storedQuantity : 1;
  out.inputs = { kind, loadValue: unitMismatch ? null : parseNumber(source.loadValue, { min: 0 }), loadUnit: unit,
    fuel: FUELS.has(source.fuel) ? source.fuel : '', reserveFuel: FUELS.has(source.reserveFuel) ? source.reserveFuel : '',
    supplyC: parseNumber(source.supplyC, { min: -273.15 }), returnC: parseNumber(source.returnC, { min: -273.15 }),
    pressureBar: parseNumber(source.pressureBar, { min: 0 }),
    medium: enumValue(source.medium, Object.keys(MEDIUM_LABELS), 'unspecified'),
    pressureReference: enumValue(source.pressureReference, Object.keys(PRESSURE_REFERENCE_LABELS), 'unspecified'),
    steamCondition: enumValue(source.steamCondition, Object.keys(STEAM_CONDITION_LABELS), 'unspecified'),
    glycolPercent: parseNumber(source.glycolPercent, { min: 0, max: 100 }), circuit: enumValue(source.circuit, ['unspecified', 'open', 'closed'], 'unspecified'),
    dhw: source.dhw === true, boilerCount: count,
    reserveBoilers: own(source, 'reserveBoilers') ? parseNumber(source.reserveBoilers, { min: 0, max: 11, integer: true }) : 0,
    mounting: enumValue(source.mounting, Object.keys(MOUNTING_LABELS), 'block'),
    operation: enumValue(source.operation, Object.keys(OPERATION_LABELS), 'year_round'),
    hydraulic: enumValue(source.hydraulic, Object.keys(HYDRAULIC_LABELS), 'unspecified'),
  };
  if (primary?.slot === 'boiler' && !primary.requiresEditorialReview) out.primary = { modelId: primary.model.id, manufacturerSlug: primary.model.slug, quantity: count };
  else if (primaryMaker) out.primary = { modelId: null, manufacturerSlug: primaryMaker.slug, quantity: count };
  const componentReviewRequests = [];
  for (const slot of SLOT_IDS) {
    const selection = object(object(r.components)[slot]);
    const c = index.contexts.get(idString(selection.modelId));
    const slug = c?.model.slug || idString(selection.manufacturerSlug);
    if (!supportsManufacturer(index, slug, slot)) continue;
    // A stale/invalid explicit model must not quietly turn into a manufacturer preference.
    if (selection.modelId && (!c || c.slot !== slot || c.requiresEditorialReview)) {
      if (c?.requiresEditorialReview) componentReviewRequests.push(c.model.id);
      continue;
    }
    out.components[slot] = { manufacturerSlug: slug, modelId: c?.model.id || null, quantity: quantity(selection.quantity) };
  }
  out.sourceRequests = [...new Set([...componentReviewRequests, ...(Array.isArray(r.sourceRequests) ? r.sourceRequests : []).map(idString)])]
    .filter(id => index.models.has(id)).slice(0, 10);
  if (primary?.requiresEditorialReview && !out.sourceRequests.includes(primary.model.id)) out.sourceRequests = [primary.model.id, ...out.sourceRequests].slice(0, 10);
  out.priceOptions = [...new Set((Array.isArray(r.priceOptions) ? r.priceOptions : []).filter(v => typeof v === 'string').map(v => plainText(v, 120).trim()).filter(Boolean))].slice(0, 64);
  const referencePricing = object(r.referencePricing);
  out.referencePricing = {packageRowId: /^[a-f0-9]{14}$/.test(idString(referencePricing.packageRowId)) ? idString(referencePricing.packageRowId) : null};
  out.notes = plainText(r.notes, 2000);
  return out;
}

export function updateInputs(draft, patch, catalog) {
  const current = normalizeDraft(draft, catalog), p = object(patch);
  const kindChanged = KINDS.has(p.kind) && p.kind !== current.inputs.kind;
  const inputs = { ...current.inputs, ...p };
  if (kindChanged && !own(p, 'loadUnit')) { inputs.loadUnit = LOAD_UNITS[p.kind][0]; inputs.loadValue = null; }
  if (kindChanged && !own(p, 'medium')) inputs.medium = 'unspecified';
  if (kindChanged && !own(p, 'steamCondition')) inputs.steamCondition = 'unspecified';
  return normalizeDraft({ ...current, inputs }, catalog);
}

export function selectPrimary(draft, modelId, catalog, options = {}) {
  const current = normalizeDraft(draft, catalog), c = getModelContext(modelId, catalog);
  if (!c || c.slot !== 'boiler' || c.requiresEditorialReview) throw new RangeError('Выберите доступную модель или серию котла');
  const count = quantity(options.quantity, 12, current.inputs.boilerCount ?? 1);
  const inputs = { ...current.inputs, kind: c.kind, boilerCount: count };
  if (c.kind !== current.inputs.kind) { inputs.loadValue = null; inputs.loadUnit = LOAD_UNITS[c.kind][0]; inputs.medium = 'unspecified'; inputs.steamCondition = 'unspecified'; }
  if (own(options, 'fuel')) inputs.fuel = FUELS.has(options.fuel) ? options.fuel : '';
  return normalizeDraft({ ...current, primary: { modelId: c.model.id, manufacturerSlug: c.model.slug, quantity: count }, inputs }, catalog);
}

export function selectPrimaryManufacturer(draft, manufacturerSlug, catalog, options = {}) {
  const current = normalizeDraft(draft, catalog), index = createCatalogIndex(catalog);
  const slug = idString(manufacturerSlug);
  if (!supportsManufacturer(index, slug, 'boiler')) throw new RangeError('Производитель котельного оборудования не найден');
  const count = quantity(options.quantity, 12, current.inputs.boilerCount ?? 1);
  const inputs = { ...current.inputs, boilerCount: count };
  if (own(options, 'fuel')) inputs.fuel = FUELS.has(options.fuel) ? options.fuel : '';
  return normalizeDraft({ ...current, primary: { modelId: null, manufacturerSlug: slug, quantity: count }, inputs }, index);
}

export function removePrimary(draft, catalog) { return { ...normalizeDraft(draft, catalog), primary: null }; }

export function setComponent(draft, slot, selection, catalog) {
  if (!SLOT_IDS.has(slot)) throw new RangeError('Unknown component slot');
  const current = normalizeDraft(draft, catalog), pick = object(selection), index = createCatalogIndex(catalog);
  const c = index.contexts.get(idString(pick.modelId));
  const slug = c?.model.slug || idString(pick.manufacturerSlug);
  if (!supportsManufacturer(index, slug, slot) || pick.modelId && (!c || c.slot !== slot || c.requiresEditorialReview)) {
    throw new RangeError('Производитель или модель не относятся к выбранному оборудованию');
  }
  return normalizeDraft({ ...current, components: { ...current.components,
    [slot]: { manufacturerSlug: slug, modelId: c?.model.id || null, quantity: quantity(pick.quantity) } } }, catalog);
}
export const selectComponent = setComponent;

export function removeComponent(draft, slot, catalog) {
  const current = normalizeDraft(draft, catalog);
  delete current.components[slot];
  return current;
}

export function addSourceRequest(draft, modelId, catalog) {
  const current = normalizeDraft(draft, catalog), c = getModelContext(modelId, catalog);
  if (!c) throw new RangeError('Карточка отсутствует в текущем каталоге');
  if (!current.sourceRequests.includes(c.model.id) && current.sourceRequests.length < 10) current.sourceRequests.push(c.model.id);
  return current;
}

export function removeSourceRequest(draft, modelId, catalog) {
  const current = normalizeDraft(draft, catalog);
  current.sourceRequests = current.sourceRequests.filter(id => id !== modelId);
  return current;
}

function rowFromSelection(selection, slot, index) {
  const context = selection.modelId ? index.contexts.get(selection.modelId) : null;
  const manufacturer = context?.manufacturer || index.manufacturers.get(selection.manufacturerSlug);
  return { slot, label: slot === 'boiler' ? 'Котёл' : COMPONENT_SLOTS.find(s => s.id === slot)?.label || slot,
    selectionType: context?.recordType || 'manufacturer', modelId: context?.model.id || null,
    manufacturerSlug: manufacturer?.slug || '', manufacturerName: manufacturer?.title || '',
    name: context?.model.model || manufacturer?.title || '', quantity: selection.quantity,
    url: context?.model.url || `/${manufacturer?.slug || ''}/`, context,
  };
}

export function getSelectionRows(draft, catalog) {
  const index = createCatalogIndex(catalog), d = normalizeDraft(draft, index), rows = [];
  if (d.primary) rows.push(rowFromSelection(d.primary, 'boiler', index));
  for (const s of COMPONENT_SLOTS) if (d.components[s.id]) rows.push(rowFromSelection(d.components[s.id], s.id, index));
  return rows;
}

const TECH_CHECKS = {
  burner: 'Проверить топливо, тепловую мощность горелки, противодавление топки по рабочей диаграмме, присоединительный фланец, длину головы, давление топлива и автоматику. Мощность котла не равна тепловой мощности горелки.',
  pump: 'Проверить рабочую точку Q–H, характеристики КПД и NPSHr, NPSHa системы, температуру, среду, материалы и допустимое давление. Мощность котла не определяет модель насоса.',
  expansion: 'Рассчитать объём расширения, предзаряд, начальное и конечное давление; проверить рабочую среду, температуру и допустимое давление. Типоразмер бака по одной мощности котла не назначается.',
  'heat-exchanger': 'Проверить тепловую нагрузку, температурные графики обоих контуров, среды, расход, потери давления и загрязнение.',
  'water-treatment': 'Проверить анализ исходной воды и требования к качеству воды изготовителя оборудования.',
  automation: 'Проверить перечень сигналов, протоколы, защиты и совместимость с котлом и горелкой.',
  valves: 'Проверить DN, PN, материалы, среду, температуру, уставки и требуемую пропускную способность.',
  'gas-regulation': 'Проверить входное/выходное давление, расход топлива, схему защит и требования горелки.',
  chimney: 'Проверить расход и температуру газов, разрежение, аэродинамику и условия отвода продуктов сгорания.',
  'steam-condensate': 'Проверить давление и расход пара/конденсата, температуры и схему возврата.',
  'pressure-maintenance': 'Проверить объём системы, среду, давление, температуру и алгоритм подпитки.',
  'diesel-generator': 'Проверить электрическую нагрузку, пусковые токи, АВР и режим резервирования.',
  'gas-generator': 'Проверить электрическую и тепловую нагрузки, параметры газа, подключение и режим работы.',
};

function numericClaimVerified(model, field) {
  if (field === 'pressure') return model.pressureKind === 'max_working_pressure_bar';
  if (field === 'temperature') return model.temperatureKind === 'maximum_operating_temperature';
  return model.verificationStatus === 'published_model_table_checked';
}

/** No output status means "compatible"; even no known conflict needs engineering review. */
export function assessSelection(draft, catalog) {
  const index = createCatalogIndex(catalog), d = normalizeDraft(draft, index), rows = getSelectionRows(d, index), issues = [];
  const add = (code, level, text, slot = null, evidence = 'engineering_review') => issues.push({ code, level, text, slot, evidence });
  const input = d.inputs, load = normalizeLoad(input.loadValue, input.loadUnit, input.kind);
  if (!d.primary) add('primary_missing', 'missing', 'Модель или серия котла не выбрана.', 'boiler', 'selection');
  if (!load.valid) add('load_missing', 'missing', 'Укажите расчётную нагрузку объекта; мощность выбранного котла её не заменяет.', 'boiler', 'user_input');
  if (!input.fuel) add('fuel_missing', 'missing', 'Основное топливо не задано.', 'boiler', 'user_input');
  if (input.boilerCount === null) add('boiler_count_invalid', 'error', 'Количество котлов должно быть целым числом от 1 до 12.', 'boiler', 'user_input');
  if (input.reserveBoilers === null || input.boilerCount !== null && input.reserveBoilers >= input.boilerCount) {
    add('reserve_invalid', 'error', 'Резервных котлов должно быть меньше общего количества; требуется хотя бы один рабочий котёл.', 'boiler', 'user_input');
  }
  if (input.supplyC !== null && input.returnC !== null && input.supplyC <= input.returnC && input.kind !== 'steam') {
    add('temperature_graph_invalid', 'error', 'Температура подачи должна быть выше температуры обратной линии.', 'boiler', 'user_input');
  }
  const workingCount = input.boilerCount !== null && input.reserveBoilers !== null && input.reserveBoilers < input.boilerCount
    ? input.boilerCount - input.reserveBoilers : null;
  for (const row of rows) {
    if (row.quantity === null) add('quantity_invalid', 'error', `${row.label}: укажите положительное целое количество.`, row.slot, 'user_input');
    if (row.selectionType === 'manufacturer') add('manufacturer_preference', 'review', `${row.label}: выбрано предпочтение по производителю; конкретная модель и её характеристики ещё не определены.`, row.slot, 'selection');
    if (row.selectionType === 'series') add('series_not_model', 'review', `${row.label}: выбрана серия; конкретный типоразмер и исполнение требуется уточнить.`, row.slot, 'catalogue');
    const c = row.context, model = c?.model;
    if (model) {
      const checked = model.verificationStatus === 'published_model_table_checked';
      if (!checked) add('passport_review', 'review', `${row.label}: полная паспортная проверка выбранного исполнения не подтверждена.`, row.slot, 'catalogue');
      if (['boiler', 'burner'].includes(row.slot)) for (const [key, label] of [['fuel', 'Основное'], ['reserveFuel', 'Резервное']]) {
        const fuel = input[key];
        if (!fuel) continue;
        if (!c.fuels.length) add('fuel_unknown', 'review', `${row.label}: ${label.toLowerCase()} топливо необходимо подтвердить по документации.`, row.slot);
        else if (!c.fuels.includes(fuel)) add('fuel_mismatch', checked ? 'error' : 'review', `${row.label}: ${label.toLowerCase()} топливо «${FUEL_LABELS[fuel]}» не указано в доступных данных выбранного оборудования.`, row.slot, checked ? 'verified_source' : 'catalogue_unverified');
      }
      if (row.slot === 'boiler') {
        if (c.kind !== input.kind) add('boiler_kind_mismatch', 'error', 'Назначение выбранного котла не соответствует типу котельной.', 'boiler', 'catalogue');
        if (input.pressureBar !== null && finite(model.pressure) !== null && input.pressureBar > model.pressure) {
          const verified = numericClaimVerified(model, 'pressure') && ['gauge', 'absolute'].includes(input.pressureReference) && input.pressureReference === model.pressureReference;
          add('pressure_exceeded', verified ? 'error' : 'review', `Требуется ${display(input.pressureBar)} бар, в карточке указано ${display(model.pressure)} бар. Проверьте исполнение и вид давления.`, 'boiler', verified ? 'verified_source' : 'catalogue_unverified');
        }
        if (input.supplyC !== null && finite(model.tempMaxC) !== null && input.supplyC > model.tempMaxC) {
          const verified = numericClaimVerified(model, 'temperature');
          add('temperature_exceeded', verified ? 'error' : 'review', `Требуется ${display(input.supplyC)} °C, опубликованный предел ${display(model.tempMaxC)} °C.`, 'boiler', verified ? 'verified_source' : 'catalogue_unverified');
        }
        if (row.selectionType === 'model' && c.categoryId !== 'block' && load.valid && c.kind === input.kind && workingCount) {
          const max = finite(input.kind === 'steam' ? model.steam : model.power);
          const required = load.normalizedValue / workingCount;
          if (max !== null && required > max) add('capacity_insufficient', numericClaimVerified(model, 'capacity') ? 'error' : 'review',
            `На рабочий котёл требуется ${display(required)} ${input.kind === 'steam' ? 'кг/ч' : 'кВт'}, опубликованный верхний предел ${display(max)}.`, 'boiler', numericClaimVerified(model, 'capacity') ? 'verified_source' : 'catalogue_unverified');
          if (model.powerRangeKind === 'nominal_setting_range') add('nominal_setting_required', 'review', 'Диапазон номинальной настройки корпуса не является диапазоном модуляции горелки; требуемую настройку нужно согласовать.', 'boiler', 'verified_source');
        }
        if (c.categoryId === 'block') add('block_composition_unknown', 'review', 'Выбрана комплектная установка: внутреннее число котлов и её производительность требуют проверки.', 'boiler');
      }
    }
    if (TECH_CHECKS[row.slot]) add('engineering_check', 'review', TECH_CHECKS[row.slot], row.slot);
  }
  if (d.components.expansion && input.circuit === 'open') add('open_expansion_scheme', 'review', 'Для открытой системы сначала уточните схему расширения; выбор мембранного бака автоматически не подтверждается.', 'expansion');
  if (d.components.burner && input.fuel === 'electric') add('electric_burner_review', 'review', 'При электрическом нагреве необходимость отдельной топливной горелки требует уточнения.', 'burner');
  if (d.sourceRequests.length) add('source_requests', 'review', `${d.sourceRequests.length} карточек сохранены для отдельного инженерного вопроса; они не входят в выбранную комплектацию.`, null, 'selection');
  add('overall_engineering_review', 'review', 'Комплектация предварительная. Отсутствие найденных противоречий не подтверждает совместимость оборудования.');
  return { status: issues.some(i => i.level === 'error') ? 'conflict' : issues.some(i => i.level === 'missing') ? 'incomplete' : 'needs_review',
    issues, rows, load, workingBoilers: workingCount, canRequest: rows.length > 0 || d.sourceRequests.length > 0,
    compatibilityConfirmed: false,
  };
}

function selectionLine(row, compact = false) {
  const type = row.selectionType === 'manufacturer' ? 'предпочтение производителя, модель уточнить' : row.selectionType === 'series' ? 'серия, типоразмер уточнить' : 'модель';
  const label = compact ? plainText(row.name, 70) : row.name;
  const dg=row.slot==='diesel-generator'&&row.context?.model?'; '+dgMetrics(row.context.model).join('; '):'';
  const gp=row.slot==='gas-generator'&&row.context?.model?'; '+gpMetrics(row.context.model).join('; '):'';
  const hx=row.slot==='heat-exchanger'&&row.context?.model?'; '+hxMetrics(row.context.model).join('; '):'';
  return `${row.label}: ${label}; ${type}; ${display(row.quantity)} шт.; ${row.modelId ? `ID ${row.modelId}` : `бренд ${row.manufacturerSlug}`}${compact ? '' : `; ${row.url}`}${hx}${gp}${dg}.`;
}

export function buildRequestText(draft, catalog) {
  const index = createCatalogIndex(catalog), d = normalizeDraft(draft, index), a = assessSelection(d, index), i = d.inputs;
  const lines = ['ПРЕДВАРИТЕЛЬНАЯ КОМПЛЕКТАЦИЯ — КОТЛЫ.PRO', 'Подбор требует инженерной проверки; это не подтверждение совместимости и не заказ.', '', 'ВЫБРАННОЕ ОБОРУДОВАНИЕ'];
  lines.push(...(a.rows.length ? a.rows.map(row => selectionLine(row)) : ['Оборудование пока не выбрано.']));
  if (d.sourceRequests.length) {
    lines.push('', 'КАРТОЧКИ ДЛЯ ОТДЕЛЬНОГО ВОПРОСА');
    for (const id of d.sourceRequests) { const m = index.models.get(id); lines.push(`${m.model}; ID ${id}; ${m.url}; в комплектацию не включено.`); }
  }
  lines.push('', 'ИСХОДНЫЕ ТРЕБОВАНИЯ', `Тип: ${KIND_LABELS[i.kind]}.`,
    `Нагрузка объекта: ${display(i.loadValue)} ${i.loadUnit}; нормализовано: ${display(a.load.normalizedValue)} ${a.load.baseUnit}.`,
    `Количество котлов: ${display(i.boilerCount)}; резервных: ${display(i.reserveBoilers)}; рабочих: ${display(a.workingBoilers)}.`,
    `Основное топливо: ${FUEL_LABELS[i.fuel] || 'уточнить'}; резервное: ${FUEL_LABELS[i.reserveFuel] || 'не задано'}.`,
    `Среда: ${MEDIUM_LABELS[i.medium]}; доля гликоля: ${i.medium === 'water-glycol' ? display(i.glycolPercent) + ' % (состав и метод задания доли уточнить)' : 'не применяется'}.`,
    `Подача / обратная: ${display(i.supplyC)} / ${display(i.returnC)} °C; давление: ${display(i.pressureBar)} бар; вид: ${PRESSURE_REFERENCE_LABELS[i.pressureReference]}.`,
    ...(i.kind === 'steam' ? [`Состояние пара: ${STEAM_CONDITION_LABELS[i.steamCondition]}.`] : []),
    `Система: ${CIRCUIT_LABELS[i.circuit]}; ГВС: ${i.dhw ? 'предусмотрено' : 'не включено'}.`,
    `Гидравлическая схема: ${HYDRAULIC_LABELS[i.hydraulic]}; размещение: ${MOUNTING_LABELS[i.mounting]}; режим: ${OPERATION_LABELS[i.operation]}.`,
    '', 'ПРОВЕРКИ И УТОЧНЕНИЯ', ...a.issues.map(x => `${x.level === 'error' ? 'Противоречие: ' : ''}${x.text}`));
  if (d.notes) lines.push('', 'КОММЕНТАРИЙ', d.notes);
  return lines.join('\n');
}

/**
 * Compact form summary, all selection IDs retained before optional prose.
 * If a caller supplies an impossibly small budget, throw rather than drop IDs
 * or return an oversized message. The default fits the existing 3000-char API.
 */
export function buildLeadSummary(draft, catalog, { maxLength = 2800 } = {}) {
  const index = createCatalogIndex(catalog), d = normalizeDraft(draft, index), a = assessSelection(d, index), i = d.inputs;
  const limit = Math.min(3000, parseNumber(maxLength, { min: 1, integer: true }) || 2800);
  const rows = a.rows.map(row => selectionLine(row, true));
  const essential = ['КОМПЛЕКТАЦИЯ КОТЛЫ.PRO — на инженерную проверку', ...rows,
    ...d.sourceRequests.map(id => `Вопрос по карточке ID ${id}; вне комплектации.`),
    `Тип: ${KIND_LABELS[i.kind]}; нагрузка ${display(a.load.normalizedValue)} ${a.load.baseUnit}; котлов ${display(i.boilerCount)}, резерв ${display(i.reserveBoilers)}.`,
    `Топливо: ${FUEL_LABELS[i.fuel] || 'уточнить'}; резервное ${FUEL_LABELS[i.reserveFuel] || 'не задано'}.`,
    `Подача/обратная ${display(i.supplyC)}/${display(i.returnC)} °C; ${display(i.pressureBar)} бар; ${CIRCUIT_LABELS[i.circuit]}; ГВС ${i.dhw ? 'да' : 'нет'}.`,
    `Совместимость не подтверждена; противоречий ${a.issues.filter(x => x.level === 'error').length}; полное ТЗ сформировано отдельно.`];
  let text = essential.join('\n');
  if (text.length > limit) {
    // IDs and quantity are the recovery keys; omit long names before any ID.
    text = [essential[0], ...a.rows.map(r => `${r.label}: ${r.modelId ? `ID ${r.modelId}` : `бренд ${r.manufacturerSlug}`}; ${display(r.quantity)} шт.; ${r.selectionType}.`),
      ...d.sourceRequests.map(id => `Вопрос ID ${id}.`), ...essential.slice(1 + rows.length + d.sourceRequests.length)].join('\n');
  }
  if (text.length > limit) throw new RangeError('Выбранные позиции не помещаются в заданный размер сообщения. Увеличьте лимит или приложите полное ТЗ.');
  if (d.notes && text.length + 15 < limit) text += `\nКомментарий: ${plainText(d.notes, limit - text.length - 14)}`;
  return text;
}

export function readDraft(storage, catalog, { allowMigration = true } = {}) {
  try {
    let raw = storage?.getItem(CONFIG_STORAGE_KEY), migratedFrom = null;
    if (!raw && storage && allowMigration) {
      raw = storage.getItem(PREVIOUS_CONFIG_STORAGE_KEY);
      if (raw) migratedFrom = 4;
    }
    if (!raw) return { draft: createDraft(), status: storage ? 'empty' : 'unavailable', message: storage ? null : 'Локальное сохранение недоступно.' };
    if (typeof raw !== 'string' || raw.length > 50000) throw new Error('Invalid stored draft');
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.schemaVersion !== (migratedFrom || SCHEMA_VERSION)) throw new Error('Draft schema mismatch');
    return { draft: normalizeDraft(parsed, catalog), status: 'loaded', message: null, ...(migratedFrom ? { migratedFrom } : {}) };
  } catch (error) {
    const invalid = error instanceof SyntaxError || /Invalid stored draft|schema mismatch/.test(error?.message || '');
    return { draft: createDraft(), status: invalid ? 'invalid' : 'unavailable', message: invalid ? 'Сохранённый подбор не удалось восстановить. Начат новый.' : 'Локальное сохранение недоступно; подбор работает в текущей вкладке.' };
  }
}

export function writeDraft(storage, draft, catalog) {
  const normalized = normalizeDraft(draft, catalog);
  try {
    if (!storage || typeof storage.setItem !== 'function') throw new Error('Storage unavailable');
    storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    return { draft: normalized, saved: true, status: 'saved', message: null };
  } catch {
    return { draft: normalized, saved: false, status: 'unavailable', message: 'Подбор сохранён только в текущей вкладке: локальное хранилище недоступно.' };
  }
}

export function clearStoredDraft(storage) {
  try { storage?.removeItem(CONFIG_STORAGE_KEY); return { cleared: !!storage }; }
  catch { return { cleared: false }; }
}
