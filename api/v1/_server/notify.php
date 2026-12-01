<?php
declare(strict_types=1);

function kotlyPrivatePath(): string {
    return dirname(__DIR__, 3) . '/../kotly-private';
}

function kotlyMailConfig(): array|false {
    $path = kotlyPrivatePath() . '/mail-config.php';
    if (!is_file($path)) return false;
    $config = require $path;
    return is_array($config) ? $config : false;
}

function kotlyWriteLead(string $file, array $lead): void {
    $tmp = $file . '.tmp-' . bin2hex(random_bytes(4));
    $json = json_encode($lead, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
    try {
        if (file_put_contents($tmp, $json, LOCK_EX) !== strlen($json)) {
            throw new RuntimeException('Could not write lead data');
        }
        if (!chmod($tmp, 0600)) {
            throw new RuntimeException('Could not protect lead data');
        }
        if (!rename($tmp, $file)) {
            throw new RuntimeException('Could not commit lead data');
        }
    } finally {
        if (is_file($tmp)) @unlink($tmp);
    }
}

function kotlySendLead(array $lead, array $config): void {
    $vendor = __DIR__ . '/vendor/autoload.php';
    if (!is_file($vendor)) {
        throw new RuntimeException('PHPMailer vendor/autoload.php missing');
    }
    require_once $vendor;
    $smtp = new PHPMailer\PHPMailer\PHPMailer(true);
    $smtp->Timeout = 12;
    $smtp->SMTPDebug = 0;
    $smtp->isSMTP();
    $smtp->Host = (string) $config['smtp_host'];
    $smtp->Port = (int) $config['smtp_port'];
    $smtp->SMTPAuth = true;
    $smtp->Username = (string) $config['smtp_user'];
    $smtp->Password = (string) $config['smtp_password'];
    $smtp->SMTPSecure = ($config['smtp_secure'] ?? 'ssl') === 'tls' ? PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS : PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS;
    $smtp->CharSet = 'UTF-8';
    $smtp->setFrom((string) $config['smtp_user'], 'kotly.pro');
    $smtp->addAddress((string) $config['recipient']);
    $smtp->Subject = 'Заявка ' . $lead['lead_id'] . ' — ' . $lead['name'];
    $lines = [
        'Имя: ' . $lead['name'],
        'Телефон: ' . $lead['phone'],
        'E-mail: ' . ($lead['email'] !== '' ? $lead['email'] : 'не указан'),
        'Организация: ' . ($lead['organization'] !== '' ? $lead['organization'] : '—'),
        'Город: ' . ($lead['city'] !== '' ? $lead['city'] : '—'),
        'Модель/серия: ' . trim($lead['series_id'] . ' ' . $lead['size_id']),
        'Страница: ' . ($lead['page_url'] !== '' ? $lead['page_url'] : 'https://kotly.pro'),
        'Согласие: ' . $lead['consent_version'],
        '',
        $lead['comment'],
    ];
    $smtp->Body = implode("\n", $lines);
    $smtp->AltBody = $smtp->Body;
    if (!$smtp->send()) {
        throw new RuntimeException('SMTP delivery failed');
    }
}
