/**
 * Stage 5: catalogue candidate screening, not an engineering approval.
 * Input scalar quantities and typed model data are kept separate from missing,
 * inherited and differently defined values. No pressure-basis conversion,
 * steam enthalpy conversion or accessory sizing is inferred here.
 */
import * as core from './configuration.js';

const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
const number = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
const positive = value => number(value) !== null && value > 0 ? value : null;
const display = value => value == null ? 'уточнить' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(value);
const FUEL_LABELS = { gas: 'газ', lpg: 'сжиженный газ', diesel: 'дизельное топливо', furnace: 'котельно-печное топливо', heavy: 'тяжёлое жидкое топливо', solid: 'твёрдое топливо', pellets: 'пеллеты', electric: 'электричество' };
const MEDIUM_LABELS = { unspecified: 'уточнить', water: 'вода', 'water-glycol': 'водно-гликолевая смесь', steam: 'пар', 'thermal-oil': 'термомасло' };
const PRESSURE_LABELS = { unspecified: 'вид давления не задан', gauge: 'избыточное', absolute: 'абсолютное' };
const STEAM_LABELS = { unspecified: 'уточнить', saturated: 'насыщенный', superheated: 'перегретый' };
const unitLabel = value => value === 'kg/h' ? 'кг/ч' : 'кВт';
const issue = (code, level, text, evidence = 'user_input') => ({ code, level, text, evidence });
const EPS = (a, b) => Math.max(1, Math.abs(a), Math.abs(b)) * Number.EPSILON * 8;
const greater = (a, b) => a - b > EPS(a, b);
const countryCodes = manufacturer => [...new Set((manufacturer?.countryCodes || []).filter(code => typeof code === 'string'))];
const countryTitles = catalog => core.createCatalogIndex(catalog).catalog.countryNames || {};
const verified = model => model?.verificationStatus === 'published_model_table_checked';

function requirements(draft) {
  const i = draft.inputs, load = core.normalizeLoad(i.loadValue, i.loadUnit, i.kind), issues = [];
  if (!load.valid) issues.push(issue('load_required', 'missing', 'Укажите положительную расчётную нагрузку объекта.'));
  if (i.boilerCount == null) issues.push(issue('boiler_count_invalid', 'error', 'Общее количество котлов должно быть целым числом от 1 до 12.'));
  if (i.reserveBoilers == null || i.boilerCount != null && i.reserveBoilers >= i.boilerCount) issues.push(issue('reserve_invalid', 'error', 'Число резервных котлов должно быть меньше общего числа; необходим минимум один рабочий котёл.'));
  if (!i.fuel) issues.push(issue('fuel_required', 'missing', 'Укажите основное топливо.'));
  if (i.medium === 'unspecified') issues.push(issue('medium_required', 'missing', 'Укажите рабочую среду котлового контура.'));
  const expectedMedium = { water: ['water', 'water-glycol'], steam: ['steam'], oil: ['thermal-oil'] }[i.kind];
  if (i.medium !== 'unspecified' && !expectedMedium.includes(i.medium)) issues.push(issue('medium_kind_conflict', 'error', 'Выбранная рабочая среда не соответствует типу котельной.'));
  if (i.medium === 'water-glycol' && i.glycolPercent == null) issues.push(issue('glycol_required', 'missing', 'Укажите долю гликоля; состав смеси и способ задания доли потребуется согласовать с изготовителем.'));
  if (i.pressureBar == null) issues.push(issue('pressure_required', 'missing', 'Укажите требуемое рабочее давление.'));
  if (i.pressureReference === 'unspecified') issues.push(issue('pressure_reference_required', 'missing', 'Уточните, задано избыточное или абсолютное давление.'));
  if (i.kind === 'steam') {
    if (i.steamCondition === 'unspecified') issues.push(issue('steam_condition_required', 'missing', 'Укажите насыщенный или перегретый пар.'));
    if (i.steamCondition === 'superheated' && i.supplyC == null) issues.push(issue('steam_temperature_required', 'missing', 'Для перегретого пара укажите рабочую температуру.'));
  } else {
    if (i.supplyC == null) issues.push(issue('supply_temperature_required', 'missing', 'Укажите температуру подачи.'));
    if (i.returnC == null) issues.push(issue('return_temperature_required', 'missing', 'Укажите температуру обратной линии.'));
    if (i.supplyC != null && i.returnC != null && i.supplyC <= i.returnC) issues.push(issue('temperature_graph_invalid', 'error', 'Температура подачи должна быть выше температуры обратной линии.'));
  }
  return { load, issues };
}

function nominalOf(context) {
  if (!context || context.recordType !== 'model' || context.slot !== 'boiler' || context.categoryId === 'block') return null;
  return positive(context.kind === 'steam' ? context.model.steam : context.model.power);
}

/** One model and homogeneous fleet only. Never promote a series/range maximum. */
export function capacityBalance(draft, catalog) {
  const d = core.normalizeDraft(draft, catalog), i = d.inputs, q = requirements(d);
  const workingBoilers = Number.isInteger(i.boilerCount) && Number.isInteger(i.reserveBoilers) && i.boilerCount > i.reserveBoilers ? i.boilerCount - i.reserveBoilers : null;
  const context = core.getModelContext(d.primary?.modelId, catalog);
  const sameKind = context?.kind === i.kind;
  const selectedNominal = sameKind ? nominalOf(context) : null;
  const loadValue = q.load.valid ? q.load.normalizedValue : null;
  const requiredPerWorkingBoiler = workingBoilers && loadValue != null ? loadValue / workingBoilers : null;
  const installedCapacity = selectedNominal != null && i.boilerCount != null ? selectedNominal * i.boilerCount : null;
  const workingCapacity = selectedNominal != null && workingBoilers != null ? selectedNominal * workingBoilers : null;
  const capacityBasis = selectedNominal == null ? null : context.model.powerRangeKind === 'nominal_setting_range' ? 'nominal_setting_upper' : 'catalogue_nominal';
  const issues = [...q.issues];
  if (d.primary && !context) issues.push(issue('primary_model_required', 'review', 'Выбран производитель; для баланса мощностей необходим конкретный типоразмер.', 'selection'));
  if (context && context.recordType !== 'model') issues.push(issue('series_not_nominal', 'review', 'Выбрана серия; её диапазон не используется как номинальная мощность конкретного котла.', 'catalogue'));
  if (context && !sameKind) issues.push(issue('selected_kind_mismatch', 'error', 'Выбранный котёл относится к другому типу котельной; он сохранён для проверки.', 'catalogue'));
  if (context?.categoryId === 'block') issues.push(issue('package_internal_count_unknown', 'review', 'Комплектная установка не считается одним котлом: её внутренний состав необходимо уточнить.', 'catalogue'));
  if (context && context.recordType === 'model' && sameKind && selectedNominal == null) issues.push(issue('nominal_missing', 'review', 'Отдельный номинал модели отсутствует; суммарная производительность не рассчитана.', 'catalogue'));
  if (capacityBasis === 'nominal_setting_upper') issues.push(issue('nominal_setting_required', 'review', 'Баланс показан по верхней опубликованной границе номинальной настройки корпуса. Фактическую настройку и диапазон регулирования требуется согласовать.', 'catalogue'));
  if (context && !verified(context.model)) issues.push(issue('nominal_source_review', 'review', 'Баланс рассчитан по данным каталога; номинал и выбранное исполнение требуют паспортной сверки.', 'catalogue_unverified'));
  if (workingCapacity != null && loadValue != null && greater(loadValue, workingCapacity)) issues.push(issue('working_capacity_shortfall', 'error', `Рабочие котлы дают ${display(workingCapacity)} ${unitLabel(q.load.baseUnit)} по данным каталога при требовании ${display(loadValue)} ${unitLabel(q.load.baseUnit)}.`, verified(context?.model) ? 'verified_source' : 'catalogue_unverified'));
  return { totalBoilers: i.boilerCount, reserveBoilers: i.reserveBoilers, workingBoilers,
    loadValue, unit: q.load.baseUnit, requiredPerWorkingBoiler, selectedNominal,
    installedCapacity, workingCapacity, margin: workingCapacity != null && loadValue != null ? workingCapacity - loadValue : null,
    selectedModelId: context?.model.id || null, capacityBasis,
    nominalLabel: capacityBasis === 'nominal_setting_upper' ? 'Верхняя граница номинальной настройки' : 'Номинал по данным каталога',
    catalogStatus: context?.model.verificationStatus || null,
    issues, status: issues.some(x => x.level === 'error') ? 'conflict' : issues.length ? 'needs_review' : 'match',
    homogeneousFleet: true, engineeringReviewRequired: true };
}

/** Only explicitly typed source fields can confirm this field-level match. */
function fieldChecks(context, draft, result) {
  const m = context.model, i = draft.inputs, issues = result.issues;
  const add = (code, level, text, evidence = 'catalogue') => issues.push(issue(code, level, text, evidence));
  const dataEvidence = verified(m) ? 'verified_source' : 'catalogue_unverified';
  if (context.kind !== i.kind) add('kind_mismatch', 'error', 'Тип котла не соответствует выбранному назначению.');
  if (context.recordType !== 'model') add('series_not_nominal', 'review', 'Карточка описывает серию; выберите конкретный типоразмер для сравнения производительности.');
  if (context.categoryId === 'block') add('package_internal_count_unknown', 'review', 'Внутренний состав комплектной установки не определён; её нельзя считать одним отдельным котлом.');
  if (result.nominalValue == null) add('nominal_missing', 'review', 'В карточке нет отдельного численного номинала модели.');
  else if (result.requiredPerWorkingBoiler != null && greater(result.requiredPerWorkingBoiler, result.nominalValue)) add('capacity_insufficient', 'error', `На рабочий котёл требуется ${display(result.requiredPerWorkingBoiler)} ${unitLabel(result.unit)}, в каталоге указано ${display(result.nominalValue)} ${unitLabel(result.unit)}.`, dataEvidence);
  if (m.powerRangeKind === 'nominal_setting_range') add('nominal_setting_required', 'review', 'Указано верхнее значение номинальной настройки корпуса. Исполнение и настройку следует согласовать; это не диапазон модуляции горелки.');
  if (!verified(m)) add('passport_review', 'review', 'Полная паспортная проверка выбранного исполнения не подтверждена.', 'catalogue_unverified');
  for (const [key, label] of [['fuel', 'Основное'], ['reserveFuel', 'Резервное']]) {
    const fuel = i[key];
    if (!fuel) continue;
    if (!context.fuels.length) add(`${key}_unknown`, 'review', `${label} топливо необходимо подтвердить по документации.`);
    else if (!context.fuels.includes(fuel)) add(`${key}_mismatch`, 'error', `${label} топливо «${FUEL_LABELS[fuel]}» не указано среди топлив модели в каталоге.`, dataEvidence);
  }
  if (m.fuelCondition) add('fuel_conditions', 'review', String(m.fuelCondition), 'catalogue');
  if (i.pressureBar != null) {
    const p = number(m.pressure);
    if (p == null) add('pressure_unknown', 'review', 'Рабочее давление модели не заполнено.');
    else {
      const typed = m.pressureKind === 'max_working_pressure_bar';
      const sameBasis = ['gauge', 'absolute'].includes(i.pressureReference) && m.pressureReference === i.pressureReference;
      if (!typed) add('pressure_type_unknown', 'review', `В карточке указано ${display(p)} бар; это значение не подтверждено как максимальное рабочее давление нужного исполнения.`);
      if (!sameBasis) add('pressure_basis_unknown', 'review', `Числа давления нельзя напрямую сопоставить без общей базы: запрос — ${PRESSURE_LABELS[i.pressureReference]}, база значения модели не совпадает или не указана. Избыточное и абсолютное давление автоматически не пересчитываются.`);
      if (greater(i.pressureBar, p)) add('pressure_exceeded', typed && sameBasis ? 'error' : 'review', `Запрошено ${display(i.pressureBar)} бар, в карточке ${display(p)} бар${typed && sameBasis ? ' на той же базе; опубликованный рабочий предел превышен' : '; нужно сверить вид давления и исполнение'}.`, typed && sameBasis ? 'verified_source' : 'catalogue_unverified');
    }
  }
  if (i.supplyC != null) {
    const t = number(m.tempMaxC);
    if (t == null) add('temperature_unknown', 'review', 'Предельная рабочая температура модели не заполнена.');
    else {
      const typed = m.temperatureKind === 'maximum_operating_temperature';
      if (!typed) add('temperature_type_unknown', 'review', `В карточке ${display(t)} °C; назначение этого предела требует подтверждения. Предел безопасности не используется как рабочая температура.`);
      if (greater(i.supplyC, t)) add('temperature_exceeded', typed ? 'error' : 'review', `Запрошено ${display(i.supplyC)} °C, в карточке ${display(t)} °C${typed ? ' как максимальная рабочая температура' : '; вид температурного предела требует сверки'}.`, typed ? 'verified_source' : 'catalogue_unverified');
    }
  }
  if (i.medium !== 'unspecified') {
    // 'mediums' is an explicitly supported catalogue extension; category alone
    // never asserts chemical compatibility or permitted glycol concentration.
    const sourceMedia = Array.isArray(m.mediums) ? m.mediums.filter(x => Object.hasOwn(MEDIUM_LABELS, x) && x !== 'unspecified') : typeof m.medium === 'string' && Object.hasOwn(MEDIUM_LABELS, m.medium) && m.medium !== 'unspecified' ? [m.medium] : [];
    if (!sourceMedia.length) add('medium_unknown', 'review', `Допуск среды «${MEDIUM_LABELS[i.medium]}» для данного исполнения отдельно не заполнен; требуется документация изготовителя.`);
    else if (!sourceMedia.includes(i.medium)) add('medium_mismatch', 'error', `Среда «${MEDIUM_LABELS[i.medium]}» не указана среди разрешённых сред модели.`, dataEvidence);
    if (i.medium === 'water-glycol') add('glycol_approval_required', 'review', `Смесь с долей гликоля ${display(i.glycolPercent)} % требует подтверждения типа гликоля, метода задания доли, ограничений температуры и материалов.`, 'engineering_review');
  }
  if (i.kind === 'steam' && i.steamCondition !== 'unspecified') {
    const conditions = Array.isArray(m.steamConditions) ? m.steamConditions : m.steamCondition ? [m.steamCondition] : [];
    if (!conditions.length) add('steam_condition_unknown', 'review', 'Наличие исполнения для выбранного состояния пара необходимо подтвердить.');
    else if (!conditions.includes(i.steamCondition)) add('steam_condition_mismatch', 'error', `Запрошен ${STEAM_LABELS[i.steamCondition]} пар, такое исполнение в карточке не указано.`, dataEvidence);
    if (i.steamCondition === 'saturated') add('saturated_parameters_review', 'review', 'Параметры насыщенного пара и требуемое давление должны быть согласованы по документации; температура по давлению здесь не вычисляется.', 'engineering_review');
  }
}

function evaluateNormalized(context, d, q, balance) {
  const result = { status: 'unavailable', issues: [...q.issues], model: context?.model || null, manufacturer: context?.manufacturer || null,
    nominalValue: nominalOf(context), unit: (context?.kind || d.inputs.kind) === 'steam' ? 'kg/h' : 'kW', requiredPerWorkingBoiler: !context || context.kind === d.inputs.kind ? balance.requiredPerWorkingBoiler : null,
    engineeringReviewRequired: true, compatibilityConfirmed: false };
  if (!context || context.slot !== 'boiler' || context.requiresEditorialReview || context.manufacturer?.published === false) {
    result.issues.push(issue('unavailable_model', 'review', 'Карточка недоступна для автоматического отбора; её можно сохранить для отдельного вопроса.', 'catalogue'));
    return result;
  }
  fieldChecks(context, d, result);
  result.status = result.issues.some(x => x.level === 'error') ? 'conflict' : result.issues.length ? 'needs_review' : 'match';
  return result;
}

export function evaluateBoilerCandidate(modelId, draft, catalog) {
  const index = core.createCatalogIndex(catalog), d = core.normalizeDraft(draft, index);
  return evaluateNormalized(core.getModelContext(modelId, index), d, requirements(d), capacityBalance(d, index));
}

/** All matching concrete catalogue rows; presentation can paginate, not truncate. */
export function findBoilerCandidates(draft, catalog, { query = '', manufacturerSlug = '', countryCode = '', includeConflicts = false } = {}) {
  const index = core.createCatalogIndex(catalog), d = core.normalizeDraft(draft, index), contexts = [...index.contexts.values()];
  const eligible = contexts.filter(c => c.slot === 'boiler' && c.kind === d.inputs.kind && c.recordType === 'model' && !c.requiresEditorialReview && c.manufacturer?.published !== false);
  const makerMap = new Map(eligible.map(c => [c.manufacturer.slug, c.manufacturer]));
  const manufacturers = core.sortManufacturerChoices([...makerMap.values()]);
  const makerOrder = new Map(manufacturers.map((m, i) => [m.slug, i]));
  const names = countryTitles(index);
  const countries = [...new Set(manufacturers.flatMap(countryCodes))].map(code => ({ code, title: names[code] || code.toUpperCase() }))
    .sort((a, b) => Number(b.code === 'ru') - Number(a.code === 'ru') || collator.compare(a.title, b.title));
  const search = typeof query === 'string' ? query.trim().toLocaleLowerCase('ru') : '';
  const filtered = eligible.filter(c => (!manufacturerSlug || c.manufacturer.slug === manufacturerSlug)
    && (!countryCode || countryCodes(c.manufacturer).includes(countryCode))
    && (!search || [c.model.model, c.model.brand, c.model.series, c.manufacturer.title, c.manufacturer.name, ...(c.manufacturer.aliases || [])].join(' ').toLocaleLowerCase('ru').includes(search)));
  const q = requirements(d), balance = capacityBalance(d, index);
  const all = filtered.map(c => evaluateNormalized(c, d, q, balance));
  const counts = { all: all.length, match: 0, needs_review: 0, conflict: 0, unavailable: 0, visible: 0 };
  for (const row of all) counts[row.status]++;
  const candidates = all.filter(c => includeConflicts || c.status !== 'conflict');
  candidates.sort((a, b) => makerOrder.get(a.manufacturer.slug) - makerOrder.get(b.manufacturer.slug)
    || collator.compare(a.model.model || '', b.model.model || '') || collator.compare(a.model.id, b.model.id));
  counts.visible = candidates.length;
  return { criteria: { ...d.inputs }, balance, candidates, total: candidates.length, counts, manufacturers, countries,
    excludedEditorial: contexts.filter(c => c.slot === 'boiler' && c.kind === d.inputs.kind && c.requiresEditorialReview).length,
    seriesCount: contexts.filter(c => c.slot === 'boiler' && c.kind === d.inputs.kind && c.recordType !== 'model').length,
    catalogueConcreteCount: eligible.length,
    scope: 'конкретные модели текущего каталога; полнота официальных линеек и паспортная сверка не гарантируются',
    countryBasis: 'manufacturer_registry', engineeringReviewRequired: true };
}

export function buildSelectionText(draft, catalog) {
  const d = core.normalizeDraft(draft, catalog), i = d.inputs, b = capacityBalance(d, catalog);
  const selected = d.primary?.modelId ? evaluateBoilerCandidate(d.primary.modelId, d, catalog) : null;
  const lines = ['КРИТЕРИИ ПОДБОРА И БАЛАНС КОТЛОВ',
    `Среда: ${MEDIUM_LABELS[i.medium]}${i.medium === 'water-glycol' ? '; доля гликоля ' + display(i.glycolPercent) + ' % (состав и метод задания доли уточнить)' : ''}.`,
    `Давление: ${display(i.pressureBar)} бар; ${PRESSURE_LABELS[i.pressureReference]}.`,
    ...(i.kind === 'steam' ? [`Пар: ${STEAM_LABELS[i.steamCondition]}; температура: ${display(i.supplyC)} °C.`] : [`Температурный график: ${display(i.supplyC)} / ${display(i.returnC)} °C.`]),
    `Общая нагрузка: ${display(b.loadValue)} ${unitLabel(b.unit)}; всего котлов: ${display(b.totalBoilers)}; резерв: ${display(b.reserveBoilers)}; рабочих: ${display(b.workingBoilers)}.`,
    `Требование на рабочий котёл: ${display(b.requiredPerWorkingBoiler)} ${unitLabel(b.unit)}.`,
    `Однотипные котлы: ${b.nominalLabel}: ${display(b.selectedNominal)} ${unitLabel(b.unit)}; сумма всех: ${display(b.installedCapacity)} ${unitLabel(b.unit)}; сумма рабочих: ${display(b.workingCapacity)} ${unitLabel(b.unit)}.`,
    `Разница рабочей производительности и нагрузки: ${display(b.margin)} ${unitLabel(b.unit)}. Значения суммированы по каталогу; фактический режим и настройку подтвердить.`,
    'Проверка выполняется по заполненным полям каталога. Пропуски не означают соответствия; отсутствие противоречий не подтверждает совместимость.'];
  const unique = new Map([...b.issues, ...(selected?.issues || [])].map(x => [x.code + ':' + x.text, x]));
  for (const entry of unique.values()) lines.push(`${entry.level === 'error' ? 'Противоречие: ' : 'Уточнить: '}${entry.text}`);
  return lines.join('\n');
}
