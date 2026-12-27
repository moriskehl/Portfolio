<?php
// Loaded through auto_prepend_file: runs the unchanged app below /demo/abiball/.
declare(strict_types=1);

if (PHP_SAPI === 'cli') {
    return;
}

(static function (): void {
    $base = '/demo/abiball';
    $root = getenv('ABIBALL_ROOT') ?: '/var/www/abiball/abiball-portal';

    ini_set('session.cookie_path', $base . '/');

    // Used for the QR code links in the PDFs.
    $https = ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    putenv('APP_BASE_URL=' . ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $base);

    // All visitors arrive from the proxy's address, so the per-IP login limit would lock everyone out.
    array_map('unlink', glob($root . '/storage/rate_limits/*.json') ?: []);

    // All visitors share one account: nothing that locks others out or shows their text to others.
    $script = str_replace('\\', '/', (string)($_SERVER['SCRIPT_FILENAME'] ?? ''));
    if (preg_match('~/(dashboard_password_change|dashboard_notes_save)\.php$~', $script)) {
        header('Location: ' . $base . '/dashboard.php?demo=blocked', true, 303);
        exit;
    }
    if (preg_match('~/public/(admin|door)/|/food_helper_[a-z_]+\.php$~', $script)) {
        http_response_code(403);
        header('Content-Type: text/html; charset=utf-8');
        exit('<!doctype html><meta charset="utf-8"><p>In der Demo deaktiviert.</p><p><a href="' . $base . '/">Zur Startseite</a></p>');
    }
    if (str_ends_with($script, '/seating_save.php') && is_string($_POST['payload'] ?? null)) {
        $data = json_decode($_POST['payload'], true);
        if (is_array($data)) {
            // Group notes are free text: keep the seeded ones.
            $seeded = json_decode((string)@file_get_contents($root . '/storage/seating/DEMO1S.json'), true);
            $data['group_notes'] = $seeded['group_notes'] ?? [];
            $_POST['payload'] = json_encode($data);
        }
    }

    header_register_callback(static function () use ($base): void {
        foreach (headers_list() as $header) {
            if (preg_match('~^Location:\s*(/(?!/|demo/).*)$~i', $header, $m)) {
                header('Location: ' . $base . $m[1], true, http_response_code());
            }
        }
    });

    ob_start(static function (string $out) use ($base): string {
        foreach (headers_list() as $header) {
            if (stripos($header, 'Content-Type:') === 0 && stripos($header, 'text/html') === false) {
                return $out;
            }
        }
        $out = preg_replace(
            [
                '~(\s(?:href|src|action|formaction|content|poster|data-[\w-]+)\s*=\s*["\'])/(?!/|demo/)~i',
                '~((?:fetch\(|url\(|location(?:\.href)?\s*=|location\.(?:assign|replace)\(|window\.open\()\s*["\'`]?)/(?!/|demo/)~',
                // Script constants such as the logo and favicon paths of the theme toggle.
                '~(["\'`])/(?=(?:images|assets)/)~',
            ],
            '${1}' . $base . '/',
            $out
        ) ?? $out;

        $form = '<form method="post" action="' . $base . '/login.php"';
        $out = str_replace($form, '<p class="small text-muted">Demo-Zugang: <strong>DEMO1S</strong> / <strong>abiball-demo</strong></p>' . $form, $out);

        if (($_GET['demo'] ?? '') === 'blocked') {
            $out = str_replace('<div class="page-content">', '<div class="page-content"><div class="alert alert-warning text-center">In der Demo deaktiviert.</div>', $out);
        }
        return $out;
    });
})();
