/** Stage 5 constructor-only price option controls. No import-time side effects. */
import { analyzePriceOptions, buildPriceOptionsText, exclusiveOptionGroup, togglePriceOption } from './pricing.js';
export { analyzePriceOptions, buildPriceOptionsText };

const numbers = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const price = amount => amount == null ? 'Стоимость уточняется' : numbers.format(amount) + ' ₽ · ориентир';

export function createPriceOptionsUI({ React, h, core, catalogue, store, legacyPrices }) {
  const e = h;
  function PriceOptions({ draft, readOnly = false }) {
    const analysis = analyzePriceOptions(draft, legacyPrices);
    const change = (key, checked) => store.updateDraft(current => core.normalizeDraft({
      ...current, priceOptions: togglePriceOption(current.priceOptions, key, checked),
    }, catalogue));
    const chooseGroup = (group, key) => store.updateDraft(current => core.normalizeDraft({
      ...current, priceOptions: togglePriceOption((current.priceOptions || []).filter(value => exclusiveOptionGroup(value) !== group), key, !!key),
    }, catalogue));
    const selected = e('div', { className: 'kp5-option-summary' },
      e('h4', {}, 'Выбранные ценовые опции'),
      analysis.selectedOptions.length
        ? e('ul', { className: 'kp5-selected-options' }, analysis.selectedOptions.map(option =>
          e('li', { key: option.key, className: 'kp5-selected-option' },
            e('div', {}, e('strong', {}, option.key),
              e('span', { className: 'kp5-option-amount' }, price(option.amount)),
              !option.inMode ? e('span', { className: 'kp4-small' }, 'Отсутствует в текущем разделе. Применимость и цену нужно уточнить.') : null),
            !readOnly ? e('button', { type: 'button', className: 'kp4-text-button',
              'aria-label': 'Удалить опцию ' + option.key, onClick: () => change(option.key, false) }, 'Удалить') : null)))
        : e('p', { className: 'kp4-note' }, 'Дополнительные ценовые опции не выбраны.'),
      analysis.warnings.length ? e('ul', { className: 'kp4-errors' }, analysis.warnings.map((warning, index) =>
        e('li', { key: warning.code + index }, warning.message))) : null,
      analysis.knownOptionsSubtotal != null ? e('p', {}, 'Известная табличная часть опций: ',
        e('strong', {}, numbers.format(analysis.knownOptionsSubtotal) + ' ₽'), '.') : null,
      analysis.selectedOptions.length && analysis.knownPackageWithOptions != null ? e('p', {}, 'Табличная основа и известные опции: ',
        e('strong', {}, numbers.format(analysis.knownPackageWithOptions) + ' ₽'), '. Ориентир требует подтверждения.') : null);

    return e('section', { className: 'kp5-price-options', 'aria-label': 'Ценовые опции котельной' },
      e('h3', {}, 'Дополнительная комплектация и работы'),
      e('p', { className: 'kp4-note' }, 'Опции из исходной таблицы для раздела «' + analysis.modeLabel +
        '». Выберите нужное: названия и суммы будут включены в технический запрос.'),
      e('p', { className: 'kp4-small' }, 'Дата действия, изготовитель, НДС и состав базовой поставки не подтверждены. Применимость опций и пересечения с выбранными моделями требуют проверки. Табличный ориентир не складывается со стоимостью конкретного оборудования.'),
      !readOnly && analysis.availableOptions.length ? e('div', { className: 'kp5-option-controls' },
        analysis.groups.length ? e('div', { className: 'kp4-inputs' }, analysis.groups.map(group => {
          const value = group.selectedKeys.length > 1 ? '__conflict__' : group.selectedKeys[0] || '';
          const extra = group.selectedKeys.filter(key => !group.options.some(option => option.key === key));
          return e('label', { className: 'kp4-field', key: group.id }, e('span', {}, group.label),
            e('select', { 'aria-label': group.label, value, onChange: event => chooseGroup(group.id, event.target.value) },
              e('option', { value: '' }, 'Не выбрано'),
              group.selectedKeys.length > 1 ? e('option', { value: '__conflict__', disabled: true }, 'Конфликт: выбрано несколько вариантов') : null,
              group.options.map(option => e('option', { key: option.key, value: option.key }, option.key + ' — ' + price(option.amount))),
              extra.map(key => e('option', { key, value: key }, key + ' — отсутствует в разделе'))),
            e('small', {}, 'Выбор заменяет другой вариант только в этой группе.'));
        })) : null,
        analysis.independentOptions.length ? e('fieldset', { className: 'kp5-option-list' },
          e('legend', {}, 'Другие опции и работы'),
          analysis.independentOptions.map(option => e('label', { key: option.key, className: 'kp5-option-row' },
            e('input', { type: 'checkbox', checked: option.selected, onChange: event => change(option.key, event.target.checked) }),
            e('span', {}, e('strong', {}, option.key), e('span', { className: 'kp5-option-amount' }, price(option.amount)))))) : null)
        : !readOnly ? e('p', { className: 'kp4-note' }, 'Для этого раздела нет доступного списка ценовых опций. Сохранённые пожелания остаются в запросе.') : null,
      selected,
      analysis.estimate.amount == null && analysis.estimate.warnings.length ? e('details', {},
        e('summary', {}, 'Почему нет числового ориентира'),
        e('ul', {}, analysis.estimate.warnings.map((warning, index) => e('li', { key: warning.code + index }, warning.message)))) : null);
  }
  return { PriceOptions };
}
