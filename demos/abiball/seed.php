<?php
// Resets the demo data. Every person here is invented.
declare(strict_types=1);

$storage = (getenv('ABIBALL_ROOT') ?: '/var/www/abiball/abiball-portal') . '/storage';

function put(string $path, string $content): void
{
    if (!is_dir(dirname($path))) {
        mkdir(dirname($path), 0770, true);
    }
    $tmp = $path . '.seed';
    if (file_put_contents($tmp, $content) !== strlen($content) || !rename($tmp, $path)) {
        fwrite(STDERR, "seed: cannot write $path\n");
        exit(1);
    }
}

function csv(array $rows, string $delimiter = ';'): string
{
    $h = fopen('php://memory', 'r+');
    foreach ($rows as $row) {
        fputcsv($h, $row, $delimiter, '"', '\\');
    }
    rewind($h);
    return stream_get_contents($h);
}

// id => [name, main guest id, amount paid]. Ids ending in S are students, L teachers.
$guests = [
    'DEMO1S'  => ['Alex Muster', 'DEMO1S', 34],
    'DEMO1B1' => ['Kim Muster', 'DEMO1S', ''],
    'DEMO1B2' => ['Mika Muster', 'DEMO1S', ''],
    'DEMO2S'  => ['Kim Beispiel', 'DEMO2S', 34],
    'DEMO2B1' => ['Toni Beispiel', 'DEMO2S', ''],
    'DEMO3S'  => ['Sam Platzhalter', 'DEMO3S', 17],
    'DEMO4S'  => ['Robin Testfeld', 'DEMO4S', 0],
    'T1L'     => ['Frau Fantasie', 'T1L', 17],
    'T2L'     => ['Herr Beispielmann', 'T2L', 17],
    'T3L'     => ['Frau Musterberg', 'T3L', 17],
    'T4L'     => ['Herr Probst-Demo', 'T4L', 0],
    'T5L'     => ['Frau Erfunden', 'T5L', 17],
];

$rows = [['id', 'name', 'is_main', 'main_id', 'login_code', 'role', 'amount_paid', 'password_changed', 'ticket_validated', 'validation_time', 'validation_person', 'amount_subsided']];
foreach ($guests as $id => [$name, $mainId, $paid]) {
    $isMain = $id === $mainId;
    // Only DEMO1S has a known code. Hashed up front so the app never rewrites it on login.
    $code = $isMain ? password_hash($id === 'DEMO1S' ? 'abiball-demo' : bin2hex(random_bytes(24)), PASSWORD_DEFAULT) : '';
    $rows[] = [$id, $name, $isMain ? '1' : '0', $mainId, $code, 'USER', $paid, '', '', '', '', ''];
}
put("$storage/data/participants.csv", csv($rows));

put("$storage/data/pricing_overrides.csv", csv([
    ['id', 'ticket_price', 'reason'],
    ['DEMO1B2', 0, 'Kind unter 4 Jahren'],
]));

put("$storage/seating/DEMO1S.json", json_encode([
    'groups' => [
        'SG1' => ['name' => 'Sitzgruppe 1', 'members' => ['DEMO1S', 'DEMO1B1']],
        'SG2' => ['name' => 'Sitzgruppe 2', 'members' => ['DEMO1B2']],
    ],
    'group_notes' => ['SG1' => 'Gern in der Nähe der Tanzfläche'],
    'person_notes' => ['DEMO1B1' => 'Vegetarisch'],
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

$item = static fn(string $id, string $name, float $price, bool $fish = false): array
    => ['id' => $id, 'name' => $name, 'price' => $price, 'available' => true, 'fish' => $fish];
put("$storage/data/menu.json", json_encode(['categories' => [
    ['id' => 'mains', 'name' => 'Hauptgerichte', 'items' => [
        $item('pasta', 'Pasta mit Tomatensoße', 6.5),
        $item('schnitzel', 'Schnitzel mit Pommes', 9.0),
        $item('wrap', 'Lachs-Wrap', 7.0, true),
    ]],
    ['id' => 'drinks', 'name' => 'Getränke', 'items' => [
        $item('water', 'Wasser 0,5 l', 1.5),
        $item('lemonade', 'Limonade 0,4 l', 2.5),
    ]],
]], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

$order = static fn(string $id, string $itemId, string $name, float $price, int $qty, float $paid, string $status): array
    => [$id, 'DEMO1S', $itemId, $name, number_format($price, 2, '.', ''), $qty, number_format($price * $qty, 2, '.', ''), number_format($price * $qty, 2, '.', ''), number_format($paid, 2, '.', ''), $status, '2026-02-10 18:30:00', '2026-02-10 18:30:00', '', ''];
put("$storage/data/food_orders.csv", "\xEF\xBB\xBF" . csv([
    ['OrderID', 'MainID', 'ItemID', 'ItemName', 'Price', 'Quantity', 'Subtotal', 'TotalPrice', 'PaidAmount', 'Status', 'CreatedAt', 'UpdatedAt', 'RedeemedAt', 'RedeemedBy'],
    $order('FOOD001', 'schnitzel', 'Schnitzel mit Pommes', 9.0, 2, 18.0, 'paid'),
    $order('FOOD002', 'lemonade', 'Limonade 0,4 l', 2.5, 3, 0.0, 'open'),
], ','));

// Votes of the other students; DEMO1S has not voted yet.
$categories = ['schnellstes_korrigieren', 'breitester_lehrer', 'wer_wird_millionaer', 'kaffeekoenig', 'gute_laune', 'stand_up_comedy', 'bester_style', 'kreativster_unterricht', 'huebscheste_lehrkraft', 'tiktok_viral', 'meiste_geduld'];
$votes = [['user_id', 'category', 'teacher_id']];
$voters = [['user_id', 'timestamp']];
foreach (['DEMO2S', 'DEMO3S', 'DEMO4S'] as $n => $voter) {
    $voters[] = [$voter, 1767225600];
    foreach ($categories as $i => $category) {
        $votes[] = [$voter, $category, 'T' . (($i + ($n === 2 ? 1 : 0)) % 5 + 1) . 'L'];
    }
}
put("$storage/data/voting/votes.csv", csv($votes));
put("$storage/data/voting/voters.csv", csv($voters));
put("$storage/data/voting/teacher_exclusions.csv", csv([['teacher_id', 'category']]));
