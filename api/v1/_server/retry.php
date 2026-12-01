<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit(1);
}
require_once __DIR__ . '/notify.php';

$config = kotlyMailConfig();
if (!$config) {
    fwrite(STDERR, "Private SMTP config missing or invalid: " . kotlyPrivatePath() . "/mail-config.php\n");
    exit(1);
}
$folder = kotlyPrivatePath() . '/leads';
if (!is_dir($folder)) exit(0);
$sent = 0;
$lock = fopen(kotlyPrivatePath() . '/.lead-lock', 'c+');
if ($lock === false) {
    fwrite(STDERR, "Could not open lead storage lock\n");
    exit(1);
}
try {
    foreach (glob($folder . '/*.json') ?: [] as $file) {
        // Share the endpoint's lock; another worker will retry a busy queue later.
        if (!flock($lock, LOCK_EX | LOCK_NB)) {
            fwrite(STDERR, "Lead queue is busy; retry deferred\n");
            break;
        }
        try {
            // Read only after acquiring the lock, so a sent record stays sent.
            $lead = json_decode((string) file_get_contents($file), true);
            if (!is_array($lead) || ($lead['delivery'] ?? '') === 'sent') continue;
            kotlySendLead($lead, $config);
            $lead['delivery'] = 'sent';
            $lead['sent_at'] = gmdate('c');
            kotlyWriteLead($file, $lead);
            $sent++;
        } catch (Throwable $error) {
            fwrite(STDERR, 'retry failed for ' . ($lead['lead_id'] ?? basename($file)) . ': ' . $error->getMessage() . "\n");
        } finally {
            flock($lock, LOCK_UN);
        }
    }
} finally {
    fclose($lock);
}
echo "retry: sent=$sent\n";
