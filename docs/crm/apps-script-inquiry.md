# Нови запитвания от таблицата към CRM-а

Целта: всяко ново запитване, което скриптът записва в таблицата, да влиза и в CRM-а на ReservAItion за секунди, с известие в Telegram. Таблицата продължава да се пълни както досега.

## Какво се настройва (еднократно)

1. Във Vercel (проект ReservAItion, Environment Variables) се добавят две променливи:
   - `CRM_INQUIRY_SECRET`: дълъг таен низ (поне 32 знака). Същият се слага в скрипта по-долу.
   - `CRM_TENANT_ID`: `b278d6a8-5643-4d20-b250-856a9dd6e5ce`
2. След добавянето се прави нов deploy (Redeploy).
3. В Apps Script се добавя функцията долу и се вика веднъж след като редът е записан в таблицата.

## Код за Apps Script

```javascript
const CRM_URL = 'https://reservaition.io/api/crm/guest-inquiry';
const CRM_SECRET = 'ТУК_СЕ_СЛАГА_ТАЙНИЯТ_КЛЮЧ'; // същият като CRM_INQUIRY_SECRET

// Вика се след като запитването е записано в таблицата.
// q: { name, phone, email, place, checkIn, checkOut, guests, message, messageId, receivedAt }
function pushToCrm(q) {
  try {
    UrlFetchApp.fetch(CRM_URL, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-crm-secret': CRM_SECRET },
      muteHttpExceptions: true,
      payload: JSON.stringify({
        name: q.name, phone: q.phone, email: q.email, place: q.place,
        checkIn: q.checkIn || null,   // във формат 2027-07-01
        checkOut: q.checkOut || null,
        guests: q.guests || null,
        message: q.message,
        externalId: q.messageId ? 'gmail:' + q.messageId : null, // същият идентификатор като в колона M на таблицата: запитване не се вкарва два пъти
        receivedAt: q.receivedAt ? new Date(q.receivedAt).toISOString() : null,
      }),
    });
  } catch (e) {
    console.error('CRM push failed', e); // грешка тук не бива да спира записа в таблицата
  }
}
```

## Правила на маршрута

- Без верен ключ отговорът е 401.
- Спам (имена от случайни букви, реклами за каталози) се приема тихо и не се записва.
- Запитване без телефон и без имейл се отказва.
- Грешни дати (напускане преди настаняване, 1970 г.) се записват без дати.
- Същият `externalId` втори път не създава второ запитване.
- Известието в Telegram има бутон „Отвори досието“.
- Резервация не се създава сама: от досието на госта натискаш „Нова резервация“.
