/**
 * KOTLY.PRO stage 5: pure, conservative price calculations.
 *
 * The inherited package table is NOT a price list for individual catalogue
 * models. Its original issuer, effective date and VAT basis are unknown.
 * It can only provide a clearly labelled preliminary table reference.
 * No dependency on the DOM, browser storage or external services.
 */

const MODES = Object.freeze({ H: 'H', water: 'H', MV: 'MV', oil: 'MV', 'thermal-oil': 'MV', P: 'P', steam: 'P' });
const FUELS = Object.freeze({ gas: 'gas', liquid: 'liquid', diesel: 'liquid', mixed: 'mixed' });
const MODE_LABELS = Object.freeze({ H: 'Водогрейная', MV: 'Термомасляная', P: 'Паровая' });
const LEGACY_SOURCE = Object.freeze({
  kind: 'legacy_embedded_table',
  label: 'Ценовая таблица из исходной версии сайта',
  verification: 'legacy_unverified',
  issuer: null,
  effectiveDate: null,
  vatMode: 'unknown',
  vatRate: null,
  currencyEvidence: 'RUB указан в исходном интерфейсе; метаданных валюты в самой таблице нет.',
});

export function parseDecimal(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const raw = value.trim().replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) return null;
  const number = Number(raw);
  return Number.isFinite(number) ? number : null;
}

function own(object, key) {
  return object != null && Object.prototype.hasOwnProperty.call(object, key);
}

function issue(code, message) { return { code, message }; }
function roundMoney(value) { return Math.round((value + Number.EPSILON) * 100) / 100; }
function validMoney(value) { return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1e12; }

/** Retain every valid inherited amount verbatim; sort capacities, never smooth. */
export function normalizeLegacyTable(raw) {
  const groups = {};
  const errors = [];
  const warnings = [];
  for (const mode of ['H', 'MV', 'P']) {
    const original = raw?.[mode];
    if (!Array.isArray(original) || !original.length) {
      groups[mode] = [];
      errors.push(issue('missing_group', `В ценовой таблице отсутствует раздел ${mode}.`));
      continue;
    }
    const seen = new Set();
    const rows = [];
    for (const entry of original) {
      const capacity = parseDecimal(entry?.capacity);
      if (!(capacity > 0) || seen.has(capacity)) {
        errors.push(issue('ambiguous_capacity', `Раздел ${mode}: некорректная или повторная мощность.`));
        continue;
      }
      seen.add(capacity);
      if (!Number.isInteger(entry.boilers) || entry.boilers < 1 || entry.boilers > 100) {
        errors.push(issue('invalid_boiler_count', `Раздел ${mode}, ${capacity} кВт: количество котлов не подтверждено.`));
        continue;
      }
      const fuel = {};
      for (const key of ['gas', 'liquid', 'mixed']) {
        if (validMoney(entry?.fuel?.[key])) fuel[key] = entry.fuel[key];
        else errors.push(issue('invalid_fuel_price', `Раздел ${mode}, ${capacity} кВт: отсутствует корректная цена ${key}.`));
      }
      const options = {};
      for (const [key, price] of Object.entries(entry?.options || {})) {
        if (validMoney(price)) options[key] = price;
        else errors.push(issue('invalid_option_price', `Раздел ${mode}, ${capacity} кВт: некорректная цена опции «${key}».`));
      }
      rows.push({ capacity, boilers: entry.boilers, fuel, options });
    }
    rows.sort((a, b) => a.capacity - b.capacity);
    for (let index = 1; index < rows.length; index += 1) {
      for (const key of ['gas', 'liquid', 'mixed']) {
        if (rows[index].fuel[key] < rows[index - 1].fuel[key]) {
          warnings.push({ ...issue('nonmonotonic_legacy_price', 'В исходной таблице цена большей мощности ниже предыдущей; значения сохранены без исправления.'), mode, fuel: key, fromCapacity: rows[index - 1].capacity, toCapacity: rows[index].capacity });
        }
      }
    }
    groups[mode] = rows;
  }
  return { schemaVersion: 1, kind: 'normalized_legacy_packages', currency: 'RUB', capacityUnit: 'kW', source: { ...LEGACY_SOURCE }, groups, errors, warnings };
}

function normalizeCapacity(value, unit) {
  const number = parseDecimal(value);
  if (!(number > 0)) return { value: null, reason: 'invalid_capacity' };
  if (['kW', 'кВт'].includes(unit)) return { value: number, reason: null };
  if (['MW', 'МВт'].includes(unit)) return { value: number * 1000, reason: null };
  return { value: null, reason: ['kg/h', 'kg/s', 't/h', 'кг/ч', 'кг/с', 'т/ч'].includes(unit) ? 'steam_mass_not_thermal_power' : 'unsupported_capacity_unit' };
}

export function exclusiveOptionGroup(key) {
  if (['Блок диспетчеризации GSM', 'Блок диспетчеризации SCADA'].includes(key)) return 'dispatch';
  if (['Проект не государственный', 'Проект государственный'].includes(key)) return 'project';
  if (/^Труба (?:дымовая высотой )?\d+\s?м$/.test(key)) return 'chimney_height';
  return null;
}

/**
 * A deliberate option choice replaces only alternatives in the same documented
 * table group. Unrelated and currently unavailable selections are retained.
 * Reading/migrating a draft never resolves a conflict by silently dropping it.
 */
export function togglePriceOption(selectedKeys, key, checked) {
  const selected = [...new Set(Array.isArray(selectedKeys) ? selectedKeys.filter(value => typeof value === 'string') : [])];
  if (typeof key !== 'string' || !key.trim()) return selected;
  if (!checked) return selected.filter(value => value !== key);
  const group = exclusiveOptionGroup(key);
  return [...selected.filter(value => value !== key && (!group || exclusiveOptionGroup(value) !== group)), key];
}

const OPTION_GROUP_LABELS = Object.freeze({
  dispatch: 'Диспетчеризация: один вариант',
  chimney_height: 'Дымовая труба: одна высота',
  project: 'Проектные работы: один вариант из таблицы',
});
const priceNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const rubles = value => value == null ? 'стоимость уточняется' : `${priceNumber.format(value)} ₽`;

/**
 * Keep the selected option intent even when the package itself cannot be priced
 * (e.g. steam mass flow or an unsupported fuel). Available names come only from
 * the inherited section; amounts come only from the chosen valid table row.
 * No option receives a guessed amount from another capacity or another mode.
 */
export function analyzePriceOptions(draft = {}, rawOrNormalized) {
  const input = draft?.inputs || {};
  const keys = [...new Set(Array.isArray(draft?.priceOptions) ? draft.priceOptions.filter(value => typeof value === 'string') : [])];
  const table = rawOrNormalized?.kind === 'normalized_legacy_packages' ? rawOrNormalized : normalizeLegacyTable(rawOrNormalized);
  const estimate = estimatePackage({ mode: input.kind, capacity: input.loadValue, capacityUnit: input.loadUnit,
    fuel: input.fuel, reserveFuel: input.reserveFuel, boilerCount: input.boilerCount, reserveCount: input.reserveBoilers,
    optionKeys: keys }, table);
  const mode = own(MODES, input.kind) ? MODES[input.kind] : null;
  const optionNames = table.errors?.length ? [] : [...new Set((table.groups?.[mode] || []).flatMap(row => Object.keys(row.options)))];
  const inMode = new Set(optionNames);
  const priced = new Map(estimate.availableOptions.map(value => [value.key, value]));
  const availableOptions = optionNames.map(key => ({ key, group: exclusiveOptionGroup(key), selected: keys.includes(key),
    amount: priced.get(key)?.amount ?? null, currency: 'RUB', status: priced.has(key) ? 'table_reference' : 'requires_quote' }));
  const selectedOptions = keys.map(key => ({ key, group: exclusiveOptionGroup(key),
    amount: priced.get(key)?.amount ?? null, currency: 'RUB', status: priced.has(key) ? 'table_reference' : 'requires_quote',
    inMode: inMode.has(key), reason: !inMode.has(key) ? 'not_in_current_section' : !priced.has(key) ? 'no_usable_row_amount' : null }));
  const conflicts = Object.entries(OPTION_GROUP_LABELS).flatMap(([group, label]) => {
    const values = keys.filter(key => exclusiveOptionGroup(key) === group);
    return values.length > 1 ? [{ group, label, keys: values }] : [];
  });
  const groups = Object.entries(OPTION_GROUP_LABELS).map(([id, label]) => ({
    id, label, options: availableOptions.filter(option => option.group === id),
    selectedKeys: keys.filter(key => exclusiveOptionGroup(key) === id),
  })).filter(group => group.options.length || group.selectedKeys.length);
  const warnings = [];
  if (selectedOptions.some(option => !option.inMode)) warnings.push(issue('selected_options_outside_section', 'Сохранены опции из другого раздела либо отсутствующие в текущей таблице. Проверьте их применимость или удалите явно.'));
  if (selectedOptions.some(option => option.amount == null)) warnings.push(issue('selected_options_without_amount', 'Для части выбранных опций нет применимой цены. Они включены в запрос без числовой стоимости.'));
  for (const conflict of conflicts) warnings.push(issue('conflicting_options', `Нужно выбрать один вариант: ${conflict.keys.map(key => `«${key}»`).join(', ')}.`));
  const knownOptionsSubtotal = selectedOptions.some(option => option.amount != null)
    ? roundMoney(selectedOptions.reduce((sum, option) => sum + (option.amount ?? 0), 0)) : null;
  return { mode, modeLabel: MODE_LABELS[mode] || 'не выбран', estimate, groups, availableOptions, selectedOptions,
    independentOptions: availableOptions.filter(option => !option.group), conflicts, warnings,
    knownOptionsSubtotal: conflicts.length ? null : knownOptionsSubtotal,
    knownPackageWithOptions: conflicts.length ? null : estimate.knownSubtotal,
    complete: false, finalTotal: null };
}

/** Full request/export text; unresolved options are retained rather than hidden. */
export function buildPriceOptionsText(draft, rawOrNormalized) {
  const result = analyzePriceOptions(draft, rawOrNormalized);
  const lines = ['ЦЕНОВЫЕ ОПЦИИ ТАБЛИЧНОЙ КОМПЛЕКТАЦИИ'];
  if (!result.selectedOptions.length) lines.push('Дополнительные ценовые опции не выбраны.');
  for (const option of result.selectedOptions) lines.push(`- ${option.key}: ${rubles(option.amount)}${option.inMode ? '' : '; в текущем разделе таблицы отсутствует, применимость уточнить'}.`);
  if (result.knownOptionsSubtotal != null) lines.push(`Известная табличная часть выбранных опций: ${rubles(result.knownOptionsSubtotal)}.`);
  if (result.selectedOptions.length && result.knownPackageWithOptions != null) lines.push(`Предварительная сумма табличной основы и известных опций: ${rubles(result.knownPackageWithOptions)}.`);
  lines.push(...result.warnings.map(warning => warning.message));
  if (result.selectedOptions.length) lines.push('Источник: ценовая таблица исходного сайта. Изготовитель, дата действия, НДС и состав базовой поставки требуют подтверждения.',
    'Опции являются запросом на комплектацию: применимость, возможное пересечение с выбранным оборудованием и объём работ проверяются отдельно.',
    'Табличная сумма не прибавляется к стоимости конкретных моделей. Окончательная цена котельной не определена.');
  return lines.join('\n');
}

/**
 * input: { mode, capacity, capacityUnit, fuel, reserveFuel?, boilerCount?,
 *          reserveCount?, optionKeys?: string[] }
 * mode = water/thermal-oil/steam or H/MV/P.
 * capacity is the same PROJECT requirement shown in the constructor. A steam
 * mass flow is never converted to thermal kW by a guessed factor.
 * amount is the base TABLE package price. finalTotal is ALWAYS null here.
 */
export function estimatePackage(input = {}, rawOrNormalized) {
  if (input === null || typeof input !== 'object') input = {};
  const table = rawOrNormalized?.kind === 'normalized_legacy_packages'
    ? rawOrNormalized : normalizeLegacyTable(rawOrNormalized);
  const result = {
    status: 'requires_quote', amount: null, finalTotal: null, currency: 'RUB',
    requestedCapacity: null, selectedCapacity: null, unit: 'kW',
    standardBoilerCount: null, requestedBoilerCount: null, reserveCount: null,
    effectiveFuel: null, mode: null, options: [], availableOptions: [], optionsSubtotal: 0,
    knownSubtotal: null, unknownOptionKeys: [], optionSelectionComplete: false,
    warnings: [issue('legacy_source_unverified', 'Дата, изготовитель и условия исходной ценовой таблицы требуют подтверждения.'), issue('vat_unknown', 'Включение НДС и его ставка не подтверждены.'), issue('table_package_only', 'Это ориентир по табличной комплектации; он не является суммой выбранных моделей и не подтверждает их поставку.')],
    source: { ...LEGACY_SOURCE }, label: 'Ориентир по табличной комплектации',
  };
  const mode = own(MODES, input.mode) ? MODES[input.mode] : null;
  result.mode = mode;
  if (!mode) {
    result.status = 'invalid';
    result.warnings.push(issue('unsupported_mode', 'Выберите тип котельной.'));
    return result;
  }
  if (table.errors?.length) {
    result.warnings.push(issue('invalid_price_table', 'Ценовая таблица не прошла проверку; числовой ориентир не рассчитывается.'));
    return result;
  }
  const capacity = normalizeCapacity(input.capacity, input.capacityUnit ?? 'kW');
  if (capacity.reason) {
    result.status = capacity.reason === 'invalid_capacity' ? 'invalid' : 'requires_quote';
    result.warnings.push(issue(capacity.reason, capacity.reason === 'steam_mass_not_thermal_power'
      ? 'Таблица паровых котельных указана в кВт. Паропроизводительность в кг/ч или т/ч нельзя автоматически приравнять к кВт; требуется расчёт по параметрам пара.'
      : capacity.reason === 'invalid_capacity' ? 'Задайте положительную расчётную нагрузку.' : 'Единица нагрузки не поддерживается ценовой таблицей.'));
    return result;
  }
  result.requestedCapacity = capacity.value;
  if (input.boilerCount != null && (!Number.isInteger(Number(input.boilerCount)) || Number(input.boilerCount) < 1 || Number(input.boilerCount) > 100)) {
    result.status = 'invalid'; result.warnings.push(issue('invalid_boiler_count', 'Количество котлов должно быть целым положительным числом.')); return result;
  }
  result.requestedBoilerCount = input.boilerCount == null ? null : Number(input.boilerCount);
  if (input.reserveCount != null && (!Number.isInteger(Number(input.reserveCount)) || Number(input.reserveCount) < 0 || (result.requestedBoilerCount != null && Number(input.reserveCount) >= result.requestedBoilerCount))) {
    result.status = 'invalid'; result.warnings.push(issue('invalid_reserve_count', 'Количество резервных котлов должно быть неотрицательным и меньше общего количества.')); return result;
  }
  result.reserveCount = input.reserveCount == null ? null : Number(input.reserveCount);
  let fuel = own(FUELS, input.fuel) ? FUELS[input.fuel] : null;
  if (!fuel) {
    result.warnings.push(issue('unsupported_fuel', 'Для выбранного топлива нет подтверждённой строки ценовой таблицы.')); return result;
  }
  if (input.reserveFuel && !['none', 'unknown'].includes(input.reserveFuel)) {
    const reserve = own(FUELS, input.reserveFuel) ? FUELS[input.reserveFuel] : null;
    if (!reserve) {
      result.warnings.push(issue('unsupported_reserve_fuel', 'Резервное топливо не соответствует имеющейся таблице; расчёт требует уточнения.')); return result;
    }
    if (reserve !== fuel || reserve === 'mixed') {
      fuel = 'mixed';
      result.warnings.push(issue('combined_fuel_reference', 'Для двух видов топлива использован табличный вариант «комбинированное»; состав горелок требует согласования.'));
    }
  }
  result.effectiveFuel = fuel;
  const rows = table.groups?.[mode] || [];
  if (!rows.length || capacity.value < rows[0].capacity || capacity.value > rows.at(-1).capacity) {
    result.warnings.push(issue('outside_table_range', 'Нагрузка находится за границами опубликованной таблицы; экстраполяция не выполняется.')); return result;
  }
  const chosen = rows.find(row => row.capacity >= capacity.value);
  if (!chosen || !validMoney(chosen.fuel?.[fuel])) {
    result.warnings.push(issue('missing_price', 'Нет корректной цены для выбранной табличной позиции.')); return result;
  }
  result.amount = chosen.fuel[fuel];
  result.availableOptions = Object.entries(chosen.options).map(([key, amount]) => ({ key, amount, currency: 'RUB', status: 'table_reference' }));
  result.selectedCapacity = chosen.capacity;
  result.standardBoilerCount = chosen.boilers;
  result.status = 'preliminary';
  if (chosen.capacity !== capacity.value) result.warnings.push(issue('ceiling_table_row', `Выбрана ближайшая табличная мощность не ниже заданной: ${chosen.capacity} кВт. Интерполяция не выполнялась.`));
  if (result.requestedBoilerCount != null && result.requestedBoilerCount !== chosen.boilers) result.warnings.push(issue('boiler_count_mismatch', `В таблице ${chosen.boilers} котлов, в конфигурации ${result.requestedBoilerCount}. Цена иной компоновки требует пересчёта.`));
  if (result.reserveCount > 0) result.warnings.push(issue('reserve_basis_unknown', 'Таблица не определяет распределение рабочих и резервных котлов; соответствие резервированию не подтверждено.'));
  const warningRows = (table.warnings || []).filter(w => w.mode === mode && w.fuel === fuel && (w.toCapacity === chosen.capacity || w.fromCapacity === chosen.capacity));
  result.warnings.push(...warningRows);

  const optionKeys = input.optionKeys ?? [];
  if (!Array.isArray(optionKeys) || optionKeys.some(key => typeof key !== 'string')) {
    result.status = 'invalid'; result.amount = null; result.warnings.push(issue('invalid_options', 'Список ценовых опций имеет неверный формат.')); return result;
  }
  const uniqueOptions = [...new Set(optionKeys)];
  const exclusive = new Map();
  let conflict = false;
  for (const key of uniqueOptions) {
    const group = exclusiveOptionGroup(key);
    if (group && exclusive.has(group)) {
      conflict = true;
      result.warnings.push(issue('conflicting_options', `Одновременно выбраны альтернативные опции: «${exclusive.get(group)}» и «${key}».`));
    } else if (group) exclusive.set(group, key);
    if (!own(chosen.options, key) || !validMoney(chosen.options[key])) {
      result.unknownOptionKeys.push(key);
      result.options.push({ key, amount: null, status: 'requires_quote' });
    } else {
      result.options.push({ key, amount: chosen.options[key], status: 'table_reference' });
      result.optionsSubtotal += chosen.options[key];
    }
  }
  if (result.unknownOptionKeys.length) result.warnings.push(issue('unpriced_options', 'Часть выбранных опций не имеет цены в выбранной строке. Известная сумма не является итогом комплектации.'));
  result.optionsSubtotal = roundMoney(result.optionsSubtotal);
  result.optionSelectionComplete = !result.unknownOptionKeys.length && !conflict;
  result.knownSubtotal = conflict ? null : roundMoney(result.amount + result.optionsSubtotal);
  if (conflict) result.status = 'requires_quote';
  return result;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Item prices require explicit identifiers, currency, VAT basis and validity.
 * No fuzzy matching, brand-wide prices or "from" prices are accepted as exact.
 */
export function validateItemPriceList(list, { asOf } = {}) {
  const errors = [];
  const invalidRows = [];
  const acceptedRows = [];
  if (!validDate(asOf)) errors.push(issue('invalid_as_of', 'Для проверки прайса нужна явная корректная дата расчёта.'));
  if (!list || list.schemaVersion !== 1 || !Array.isArray(list.items)) errors.push(issue('invalid_price_list', 'Формат модельного прайс-листа не поддерживается.'));
  if (errors.length) return { valid: false, errors, invalidRows, acceptedRows };
  const activeIds = new Set();
  for (const [index, item] of list.items.entries()) {
    const reasons = [];
    if (typeof item?.modelId !== 'string' || !item.modelId.trim()) reasons.push('missing_model_id');
    if (item?.verification !== 'verified' || item?.priceType !== 'exact') reasons.push('price_not_verified_exact');
    if (!validMoney(item?.amount)) reasons.push('invalid_amount');
    if (typeof item?.currency !== 'string' || !/^[A-Z]{3}$/.test(item.currency)) reasons.push('invalid_currency');
    if (!['included', 'excluded', 'not_applicable'].includes(item?.vatMode)) reasons.push('vat_basis_unknown');
    if (['included', 'excluded'].includes(item?.vatMode) && (typeof item.vatRate !== 'number' || !Number.isFinite(item.vatRate) || item.vatRate < 0 || item.vatRate > 100)) reasons.push('vat_rate_unknown');
    if (!validDate(item?.validFrom) || !validDate(item?.validUntil) || item.validFrom > item.validUntil) reasons.push('invalid_validity');
    else if (asOf < item.validFrom || asOf > item.validUntil) reasons.push('outside_validity');
    if (!item?.source || typeof item.source.label !== 'string' || !item.source.label.trim() || typeof item.source.reference !== 'string' || !item.source.reference.trim()) reasons.push('missing_source');
    // Historical or otherwise invalid rows must not shadow one active price.
    if (!reasons.length && activeIds.has(item.modelId)) reasons.push('duplicate_model_price');
    if (!reasons.length) activeIds.add(item.modelId);
    if (reasons.length) invalidRows.push({ index, modelId: item?.modelId ?? null, reasons });
    else acceptedRows.push({ ...item, source: { ...item.source } });
  }
  // Duplicate IDs make all related prices ambiguous, including the first row.
  const ambiguousIds = new Set(invalidRows.filter(row => row.reasons.includes('duplicate_model_price')).map(row => row.modelId));
  const filtered = acceptedRows.filter(row => !ambiguousIds.has(row.modelId));
  for (const row of acceptedRows) if (ambiguousIds.has(row.modelId)) invalidRows.push({ modelId: row.modelId, reasons: ['duplicate_model_price'] });
  return { valid: invalidRows.length === 0, errors, invalidRows, acceptedRows: filtered };
}

/**
 * Exact item calculation is separate from the inherited package estimate.
 * A complete total is provided only for nonempty, completely priced selections
 * under the same currency AND VAT basis. No currency or tax-rate conversion.
 */
export function priceSelection(items, priceList, { asOf } = {}) {
  const validation = validateItemPriceList(priceList, { asOf });
  const result = { status: 'incomplete', complete: false, total: null, knownSubtotal: null, knownSubtotals: [], currency: null, vatMode: null, vatRate: null, items: [], missingItemIds: [], warnings: [], asOf: validDate(asOf) ? asOf : null };
  if (!Array.isArray(items)) {
    result.status = 'invalid'; result.warnings.push(issue('invalid_selection', 'Состав комплектации имеет неверный формат.')); return result;
  }
  if (!items.length) {
    result.status = 'empty'; result.warnings.push(issue('empty_selection', 'Оборудование ещё не выбрано.')); return result;
  }
  if (validation.errors.length) result.warnings.push(...validation.errors);
  const prices = new Map(validation.acceptedRows.map(row => [row.modelId, row]));
  const selectedIds = new Set();
  const subtotals = new Map();
  for (const [index, selected] of items.entries()) {
    const id = typeof selected?.id === 'string' && selected.id ? selected.id : `selection-${index + 1}`;
    const modelId = typeof selected?.modelId === 'string' && selected.modelId ? selected.modelId : null;
    const quantity = parseDecimal(selected?.quantity);
    const priced = modelId ? prices.get(modelId) : null;
    const duplicate = selectedIds.has(id);
    selectedIds.add(id);
    const row = { id, modelId, quantity, unitPrice: null, lineTotal: null, currency: null, vatMode: null, vatRate: null, status: 'requires_quote', source: null, validFrom: null, validUntil: null };
    if (duplicate || !Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
      row.status = 'invalid';
      result.warnings.push(issue(duplicate ? 'duplicate_selection_id' : 'invalid_quantity', duplicate ? 'Повторяется идентификатор позиции комплектации.' : 'Количество оборудования должно быть положительным целым числом.'));
    } else if (priced && !validation.errors.length && !Number.isSafeInteger(Math.round(priced.amount * 100) * quantity)) {
      row.status = 'invalid';
      result.warnings.push(issue('amount_overflow', 'Сумма позиции превышает безопасную точность расчёта; требуется отдельная проверка.'));
    } else if (priced && !validation.errors.length) {
      row.unitPrice = priced.amount; row.lineTotal = Math.round(priced.amount * 100) * quantity / 100;
      row.currency = priced.currency; row.vatMode = priced.vatMode;
      row.vatRate = priced.vatMode === 'not_applicable' ? null : priced.vatRate;
      row.status = 'priced'; row.source = { ...priced.source };
      row.validFrom = priced.validFrom; row.validUntil = priced.validUntil;
      const key = `${row.currency}|${row.vatMode}|${row.vatRate ?? ''}`;
      const group = subtotals.get(key) || { currency: row.currency, vatMode: row.vatMode, vatRate: row.vatRate, amount: 0 };
      const sumCents = Math.round(group.amount * 100) + Math.round(row.lineTotal * 100);
      if (!Number.isSafeInteger(sumCents)) {
        row.status = 'invalid'; row.lineTotal = null;
        result.warnings.push(issue('amount_overflow', 'Сумма выбранных позиций превышает безопасную точность расчёта; требуется отдельная проверка.'));
      } else {
        group.amount = sumCents / 100; subtotals.set(key, group);
      }
    }
    if (row.status !== 'priced') result.missingItemIds.push(id);
    result.items.push(row);
  }
  result.knownSubtotals = [...subtotals.values()];
  if (result.knownSubtotals.length === 1) {
    const group = result.knownSubtotals[0];
    result.knownSubtotal = group.amount; result.currency = group.currency; result.vatMode = group.vatMode; result.vatRate = group.vatRate;
  }
  if (result.knownSubtotals.length > 1) result.warnings.push(issue('mixed_price_basis', 'Цены в разных валютах или с разными условиями НДС нельзя складывать в один итог без согласования.'));
  result.complete = result.missingItemIds.length === 0 && result.knownSubtotals.length === 1;
  if (result.complete) { result.status = 'complete'; result.total = result.knownSubtotal; }
  else if (result.items.some(row => row.status === 'invalid')) result.status = 'invalid';
  if (result.missingItemIds.length) result.warnings.push(issue('unpriced_selection', 'Для части оборудования нет действующей подтверждённой цены. Неизвестные позиции не считаются бесплатными; полный итог не определён.'));
  if (result.complete) result.warnings.push(issue('equipment_subtotal_only', 'Сумма относится только к указанным позициям оборудования по принятому прайсу; инженерная применимость и прочие работы подтверждаются отдельно.'));
  return result;
}

export const pricingContract = Object.freeze({ schemaVersion: 1, modes: MODE_LABELS, packageCurrency: 'RUB', packageCapacityUnit: 'kW', source: LEGACY_SOURCE });
