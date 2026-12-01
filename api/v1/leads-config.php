<?php
/** Stage-4 configuration endpoint. Existing leads.php and mail queue remain unchanged. */
declare(strict_types=1);
require_once __DIR__ . '/_server/notify.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');

function reply(array $body, int $status): never {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function utfLength(string $text): int {
    if (function_exists('mb_strlen')) return mb_strlen($text, 'UTF-8');
    $count = preg_match_all('/./us', $text);
    return $count === false ? strlen($text) : $count;
}

function value(array $input, string $key, int $max = 300): string {
    // Do not slice: callers validate length before accepting or storing a field.
    $raw = $input[$key] ?? '';
    return is_string($raw) ? trim(str_replace(["\r\n", "\r"], "\n", $raw)) : '';
}

function validateTextField(array $input, string $key, int $max, array &$errors, bool $multiline = false): string {
    $raw = $input[$key] ?? '';
    if (!is_string($raw)) {
        $errors[$key] = 'Поле должно содержать текст';
        return '';
    }
    $text = value($input, $key, $max);
    if (preg_match('//u', $text) !== 1) {
        $errors[$key] = 'Текст должен быть в кодировке UTF-8';
        return '';
    }
    if (utfLength($text) > $max) $errors[$key] = 'Допустимо не более ' . $max . ' символов';
    if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $text)) {
        $errors[$key] = 'Текст содержит недопустимые управляющие символы';
    }
    if (!$multiline && str_contains($text, "\n")) $errors[$key] = 'Поле должно быть однострочным';
    return $text;
}

function validatedInput(): array {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        reply(['message' => 'Только POST-запрос'], 405);
    }
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '') {
        $host = parse_url($origin, PHP_URL_HOST);
        $scheme = parse_url($origin, PHP_URL_SCHEME);
        if (!in_array($host, ['kotly.pro', 'www.kotly.pro'], true) || $scheme !== 'https') {
            reply(['message' => 'Недопустимый источник запроса'], 403);
        }
    }
    $size = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($size > 131072) {
        reply(['message' => 'Слишком большой запрос'], 413);
    }
    $type = (string) ($_SERVER['CONTENT_TYPE'] ?? '');
    if (str_contains($type, 'application/json')) {
        $raw = file_get_contents('php://input', false, null, 0, 131073);
        if ($raw === false || strlen($raw) > 131072) reply(['message' => 'Слишком большой запрос'], 413);
        $input = json_decode($raw, true);
        if (!is_array($input)) reply(['message' => 'Некорректный JSON'], 422);
        return $input;
    }
    if (str_contains($type, 'application/x-www-form-urlencoded')) {
        $raw = file_get_contents('php://input', false, null, 0, 131073);
        if ($raw === false || strlen($raw) > 131072) reply(['message' => 'Слишком большой запрос'], 413);
        return $_POST;
    }
    reply(['message' => 'Поддерживаются JSON и form-данные'], 415);
}

try {
    $input = validatedInput();
    $errors = [];
    $name = validateTextField($input, 'name', 100, $errors);
    $phone = validateTextField($input, 'phone', 40, $errors);
    $email = validateTextField($input, 'email', 120, $errors);
    $comment = validateTextField($input, 'comment', 3000, $errors, true);
    $specification = validateTextField($input, 'specification', 32000, $errors, true);
    $submissionId = validateTextField($input, 'submission_id', 60, $errors);
    $consent = $input['consent'] ?? false;
    $consentVersion = validateTextField($input, 'consent_version', 80, $errors);
    $configurationVersion = $input['configuration_version'] ?? null;
    foreach (['organization' => 200, 'city' => 120, 'series_id' => 160, 'size_id' => 160, 'category_id' => 30, 'page_url' => 300] as $field => $limit) {
        validateTextField($input, $field, $limit, $errors);
    }
    if ($specification === '') $errors['specification'] = 'Передайте состав и параметры конфигурации';
    if (!in_array($configurationVersion, [4, '4'], true)) $errors['configuration_version'] = 'Неподдерживаемая версия конфигурации';

    if (value($input, 'website', 100) !== '') {
        reply(['message' => 'Заявка не принята', 'errors' => ['form' => 'Проверьте поля формы']], 422);
    }
    if ($name === '' || utfLength($name) > 100) $errors['name'] = 'Укажите имя (до 100 символов)';
    if (preg_match('/\d/', $name) && utfLength($name) < 2) $errors['name'] = 'Укажите имя';
    if (strlen(preg_replace('/\D/', '', $phone)) < 8 || utfLength($phone) > 40) {
        $errors['phone'] = 'Укажите телефон полностью (8+ цифр)';
    }
    if ($email !== '' && (utfLength($email) > 120 || !filter_var($email, FILTER_VALIDATE_EMAIL))) {
        $errors['email'] = 'Проверьте адрес почты';
    }
    if (utfLength($comment) > 3000) $errors['comment'] = 'Комментарий длиннее 3000 символов';
    if (utfLength($specification) > 32000) $errors['specification'] = 'Техническое задание длиннее 32000 символов';
    if ($submissionId !== '' && !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $submissionId)) {
        $errors['submission_id'] = 'Некорректный ключ заявки';
    }
    if (!in_array($consent, [true, 'true', '1', 'on', 1], true)) {
        $errors['consent'] = 'Нужно согласие на обработку персональных данных';
    }
    $consentVersion = $consentVersion !== '' ? $consentVersion : 'kotly-consent-2026-11-24';
    if (!in_array($consentVersion, ['kotly-consent-2026-11-24', 'kotly-consent-draft-2026-11-15'], true)) {
        $errors['consent'] = 'Откройте текст согласия ещё раз: версия изменилась';
    }
    if ($errors !== []) {
        reply(['message' => 'Проверьте поля', 'errors' => $errors], 422);
    }

    $configurationNotice = 'Предварительная конфигурация пользователя: состав оборудования, совместимость и расчёт стоимости требуют проверки. Указанные клиентом цены не являются подтверждённым предложением сервера.';
    $fullComment = $configurationNotice . "\n\nТЕХНИЧЕСКОЕ ЗАДАНИЕ\n" . $specification;
    if ($comment !== '') $fullComment .= "\n\nКОММЕНТАРИЙ ПОЛЬЗОВАТЕЛЯ\n" . $comment;

    $config = kotlyMailConfig();
    if (!$config) {
        reply(['message' => 'Почта не настроена на сервере. Напишите на info@kotly.pro.'], 503);
    }
    $folder = kotlyPrivatePath() . '/leads';
    if (!is_dir($folder) && !mkdir($folder, 0700, true) && !is_dir($folder)) {
        throw new RuntimeException('Could not create storage folder');
    }
    $lock = fopen(kotlyPrivatePath() . '/.lead-lock', 'c+');
    if ($lock === false || !flock($lock, LOCK_EX)) {
        throw new RuntimeException('Could not lock storage');
    }

    $id = $submissionId !== '' ? $submissionId : strtolower(bin2hex(random_bytes(16)));
    $file = $folder . '/' . $id . '.json';
    $replay = is_file($file);
    $fingerprint = hash('sha256', json_encode($input, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
    if ($replay) {
        $lead = json_decode((string) file_get_contents($file), true);
        if (!is_array($lead) || ($lead['fingerprint'] ?? '') !== $fingerprint) {
            flock($lock, LOCK_UN);
            fclose($lock);
            reply(['message' => 'Эта заявка уже принята с другими данными. Не перезаписываем её.'], 409);
        }
    }

    $remote = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $ipHash = hash('sha256', $remote);
    $rateFile = kotlyPrivatePath() . '/.rate-' . $ipHash;
    $current = time();
    $timestamps = is_array(json_decode((string) @file_get_contents($rateFile), true))
        ? array_values(array_filter(json_decode((string) @file_get_contents($rateFile), true), fn ($t) => is_int($t) && $t > $current - 60))
        : [];
    if (count($timestamps) >= 10) {
        flock($lock, LOCK_UN);
        fclose($lock);
        reply(['message' => 'Слишком много заявок. Повторите через минуту.'], 429);
    }
    $timestamps[] = $current;
    file_put_contents($rateFile, json_encode($timestamps), LOCK_EX);
    chmod($rateFile, 0600);

    // An idempotent replay keeps the original identity and delivery status.
    if (!$replay) {
        $lead = [
            'lead_id' => 'KOT-' . gmdate('Ymd-His') . '-' . strtoupper(bin2hex(random_bytes(3))),
            'submission_id' => $id,
            'created_at' => gmdate('c'),
            'name' => $name,
            'phone' => $phone,
            'email' => $email,
            'organization' => value($input, 'organization', 200),
            'city' => value($input, 'city', 120),
            'user_comment' => $comment,
            'specification' => $specification,
            'configuration_version' => 4,
            'configuration_notice' => $configurationNotice,
            'price_status' => 'client_provided_unverified',
            // The unchanged sender and cron both forward this complete plaintext field.
            'comment' => $fullComment,
            'series_id' => value($input, 'series_id', 160),
            'size_id' => value($input, 'size_id', 160),
            'category_id' => value($input, 'category_id', 30),
            'page_url' => value($input, 'page_url', 300),
            'consent_version' => $consentVersion,
            'fingerprint' => $fingerprint,
            'delivery' => 'pending',
            'sent_at' => null,
        ];
        kotlyWriteLead($file, $lead);
    }

    if ($lead['delivery'] !== 'sent') {
        try {
            kotlySendLead($lead, $config);
            $lead['delivery'] = 'sent';
            $lead['sent_at'] = gmdate('c');
            kotlyWriteLead($file, $lead);
        } catch (Throwable $mailError) {
            error_log('kotly.pro pending email ' . $lead['lead_id'] . ': ' . $mailError->getMessage());
        }
    }
    flock($lock, LOCK_UN);
    fclose($lock);
    reply([
        'lead_id' => $lead['lead_id'],
        'status' => 'accepted',
        'delivery' => $lead['delivery'],
        'replay' => $replay,
        'message' => $lead['delivery'] === 'sent' ? 'Заявка принята и отправлена на почту' : 'Заявка принята и сохранена. Отправим письмо автоматически.',
    ], $replay ? 200 : 202);
} catch (Throwable $error) {
    error_log('kotly.pro lead endpoint failure: ' . $error->getMessage());
    reply(['message' => 'Не удалось обработать заявку. Попробуйте позже или напишите на info@kotly.pro.'], 503);
}
