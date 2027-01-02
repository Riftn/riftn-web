const messages: Record<string, { required: string; signIn: string; offline: string }> = {
  en: { required: 'You need a pass or a Chad NFT to play.', signIn: 'Sign in', offline: 'Couldn’t check access.' },
  ar: { required: 'تحتاج إلى بطاقة دخول أو رمز Chad NFT للعب.', signIn: 'تسجيل الدخول', offline: 'تعذر التحقق من صلاحية الدخول.' },
  es: { required: 'Necesitas un pase o un NFT de Chad para jugar.', signIn: 'Iniciar sesión', offline: 'No se pudo comprobar el acceso.' },
  fr: { required: 'Il faut un pass ou un NFT Chad pour jouer.', signIn: 'Se connecter', offline: 'Impossible de vérifier l’accès.' },
  nl: { required: 'Je hebt een pas of een Chad NFT nodig om te spelen.', signIn: 'Inloggen', offline: 'Toegang controleren lukt niet.' },
  tr: { required: 'Oynamak için bir geçiş kartın veya Chad NFT’n olmalı.', signIn: 'Giriş yap', offline: 'Erişim kontrol edilemedi.' },
};

export function chadEntryCopy(languages: readonly string[] = []) {
  for (const language of languages) {
    if (Object.prototype.hasOwnProperty.call(messages, language)) return messages[language];
  }
  return messages.en;
}
