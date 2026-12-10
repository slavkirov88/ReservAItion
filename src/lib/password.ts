export const PASSWORD_MIN = 8

/** Проверка на новата парола преди смяната; връща текст за грешка или null. */
export function passwordProblem(current: string, next: string, repeat: string): string | null {
  if (!current) return 'Въведи сегашната парола.'
  if (next.length < PASSWORD_MIN) return `Новата парола трябва да е поне ${PASSWORD_MIN} знака.`
  if (next.length > 72) return 'Новата парола е твърде дълга (до 72 знака).'
  if (next !== repeat) return 'Двете нови пароли не съвпадат.'
  if (next === current) return 'Новата парола е същата като сегашната.'
  return null
}
