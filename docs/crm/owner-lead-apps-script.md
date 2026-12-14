# Нови собственици от имейла „New Entry“ към CRM-а

Формата за собственици на сайта праща имейл „New Entry“ от info@studiotodomoreto.com (полета: Имена, Телефон, Локация на имота, Тип на имота, Колко имота имаш?). Скриптът го чете от пощата и го праща към `/api/crm/owner-lead`. В CRM-а (Собственици) се появява „Нов“ запис и идва съобщение в Telegram. Познат телефон не променя етапа, а добавя бележка.

## Настройка (еднократно)

1. В същия Apps Script проект („Студиото До Морето CRM“) добави кода долу. Ключът `CRM_SECRET` вече е в Script Properties, същият като за гостите.
2. Пусни `syncOwnerEntries` веднъж на ръка и разреши достъпа до Gmail. Първото пускане вкарва и старите „New Entry“ от последните 120 дни.
3. Triggers → Add Trigger → `syncOwnerEntries`, Time-driven, на всеки 5 минути.

Всяко обработено писмо получава етикет `crm-owner`, така че не се праща два пъти.

## Код

```javascript
const OWNER_URL = 'https://reservaition.io/api/crm/owner-lead';
const OWNER_LABEL = 'crm-owner';
const OWNER_FIELDS = ['Имена', 'Телефон', 'Локация на имота', 'Тип на имота', 'Колко имота имаш?'];

// Взима стойността между етикета на полето и следващия етикет (или края на текста).
function ownerField_(text, label) {
  const start = text.indexOf(label);
  if (start < 0) return '';
  const from = start + label.length;
  let end = text.length;
  OWNER_FIELDS.concat(['Sent from']).forEach(function (other) {
    if (other === label) return;
    const i = text.indexOf(other, from);
    if (i >= 0 && i < end) end = i;
  });
  return text.substring(from, end).replace(/\s+/g, ' ').trim();
}

function syncOwnerEntries() {
  const secret = PropertiesService.getScriptProperties().getProperty('CRM_SECRET');
  const label = GmailApp.getUserLabelByName(OWNER_LABEL) || GmailApp.createLabel(OWNER_LABEL);
  const threads = GmailApp.search('from:info@studiotodomoreto.com subject:"New Entry" -label:' + OWNER_LABEL + ' newer_than:120d', 0, 50);
  threads.reverse().forEach(function (thread) {
    let ok = true;
    thread.getMessages().forEach(function (m) {
      const text = m.getPlainBody();
      const count = parseInt(ownerField_(text, 'Колко имота имаш?'), 10);
      const res = UrlFetchApp.fetch(OWNER_URL, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-crm-secret': secret },
        muteHttpExceptions: true,
        payload: JSON.stringify({
          name: ownerField_(text, 'Имена'),
          phone: ownerField_(text, 'Телефон'),
          location: ownerField_(text, 'Локация на имота'),
          propertyType: ownerField_(text, 'Тип на имота'),
          propertiesCount: isNaN(count) ? null : count,
          source: 'site',
        }),
      });
      if (res.getResponseCode() >= 300) { ok = false; console.error('CRM owner push failed', res.getResponseCode(), res.getContentText()); }
    });
    if (ok) thread.addLabel(label); // само при успех: иначе се опитва пак на следващия кръг
  });
}
```

## Проверка

1. Попълни формата на сайта с тестов телефон.
2. До 5 минути в CRM-а (Собственици) има „Нов“ запис и идва съобщение в Telegram.
3. Попълни я втори път със същия телефон: няма нов запис, а нова бележка в досието.
