# Нови собственици от формата на сайта към CRM-а

Целта: всеки, който попълни формата за собственици на сайта, да се появи в CRM-а (Собственици, етап „Нов“) за секунди, с известие в Telegram. Познат телефон не променя етапа, а добавя бележка.

## Какво се настройва (еднократно)

Във Vercel вече са `CRM_INQUIRY_SECRET` и `CRM_TENANT_ID` (същите като за запитванията от гости). Нищо ново там.

В WordPress, в приставката WPCode, се добавя нов код (тип PHP, място „Навсякъде“, активен). В `FORM_ID` се слага номерът на формата за собственици.

## Код за WPCode

```php
add_action('wpforms_process_complete', function ($fields, $entry, $form_data, $entry_id) {
    $FORM_ID = 0; // ТУК: номерът на формата за собственици
    $SECRET  = 'ТУК_СЕ_СЛАГА_ТАЙНИЯТ_КЛЮЧ'; // същият като CRM_INQUIRY_SECRET
    if ((int) $form_data['id'] !== $FORM_ID) return;

    // Полетата се четат по име (етикет), не по номер: наредбата във формата може да се сменя.
    $by = [];
    foreach ($fields as $f) { $by[mb_strtolower(trim($f['name']))] = trim((string) $f['value']); }
    $pick = function (array $keys) use ($by) {
        foreach ($by as $label => $value) {
            foreach ($keys as $k) { if (mb_strpos($label, $k) !== false && $value !== '') return $value; }
        }
        return '';
    };

    wp_remote_post('https://reservaition.io/api/crm/owner-lead', [
        'timeout' => 8,
        'headers' => ['Content-Type' => 'application/json', 'x-crm-secret' => $SECRET],
        'body'    => wp_json_encode([
            'name'            => $pick(['име', 'name']),
            'phone'           => $pick(['телефон', 'phone']),
            'email'           => $pick(['имейл', 'email', 'e-mail']),
            'location'        => $pick(['град', 'локация', 'къде', 'location']),
            'propertyType'    => $pick(['тип', 'имот']),
            'propertiesCount' => (int) $pick(['брой']) ?: null,
            'message'         => $pick(['съобщение', 'коментар', 'message']),
            'source'          => 'site',
        ]),
    ]);
}, 10, 4);
```

Грешка тук не спира формата: отговорът на сайта не се чака.

## Проверка

1. Попълни формата с тестов телефон.
2. В CRM-а (Собственици) се появява „Нов“ запис и идва съобщение в Telegram.
3. Попълни я втори път със същия телефон: няма нов запис, а нова бележка в досието.
