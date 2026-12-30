// The page behind "Copy code" in our sign-in emails. The code comes after the
// # in the address, so it is never sent to a server, and the page loads no
// analytics. Opening it does nothing to the code: a mail scanner can visit it
// and the code still works.
(function () {
  var WORDS = {
    en: ['Your code', 'Copy code', 'Copied', 'Go back to Riftn and paste it.', 'Press and hold the code to copy it.', 'No code here. Open the newest email from Riftn and tap Copy code again.'],
    es: ['Tu código', 'Copiar código', 'Copiado', 'Vuelve a Riftn y pégalo.', 'Mantén pulsado el código para copiarlo.', 'Aquí no hay ningún código. Abre el último email de Riftn y toca Copy code otra vez.'],
    fr: ['Votre code', 'Copier le code', 'Copié', 'Retournez sur Riftn et collez-le.', 'Appuyez longuement sur le code pour le copier.', "Aucun code ici. Ouvrez le dernier e-mail de Riftn et touchez à nouveau Copy code."],
    nl: ['Je code', 'Code kopiëren', 'Gekopieerd', 'Ga terug naar Riftn en plak hem.', 'Houd de code ingedrukt om hem te kopiëren.', 'Geen code gevonden. Open de nieuwste e-mail van Riftn en tik opnieuw op Copy code.'],
    tr: ['Kodun', 'Kodu kopyala', 'Kopyalandı', 'Riftn’e dön ve yapıştır.', 'Kopyalamak için koda basılı tut.', 'Burada kod yok. Riftn’den gelen en son e-postayı aç ve Copy code’a tekrar dokun.'],
    ar: ['رمزك', 'نسخ الرمز', 'تم النسخ', 'ارجع إلى Riftn والصقه.', 'اضغط مطولاً على الرمز لنسخه.', 'لا يوجد رمز هنا. افتح أحدث رسالة من Riftn واضغط Copy code مرة أخرى.']
  };
  var lang = String(navigator.language || 'en').slice(0, 2).toLowerCase();
  if (!WORDS[lang]) lang = 'en';
  var words = WORDS[lang];
  var el = function (id) { return document.getElementById(id); };
  var code = '';
  var back = 0;

  document.documentElement.lang = lang;
  if (lang === 'ar') document.documentElement.dir = 'rtl';

  function rest() {
    el('word').textContent = words[1];
    el('sheets').style.display = '';
    el('tick').style.display = 'none';
  }

  function show() {
    // Digits only, so nobody can put their own words on a Riftn page.
    var found = /^#(\d{6,8})$/.exec(location.hash);
    code = found ? found[1] : '';
    clearTimeout(back);
    el('code').hidden = el('copy').hidden = !code;
    el('code').textContent = code;
    el('label').textContent = words[0];
    el('label').hidden = !code;
    el('hint').textContent = code ? '' : words[5];
    rest();
  }

  // For browsers and in-app views without the clipboard API.
  function oldCopy() {
    var box = document.createElement('textarea');
    box.value = code;
    box.readOnly = true;
    box.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
    document.body.appendChild(box);
    box.select();
    box.setSelectionRange(0, code.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    box.remove();
    return ok;
  }

  function done(ok) {
    el('hint').textContent = ok ? words[3] : words[4];
    if (!ok) return;
    el('word').textContent = words[2];
    el('sheets').style.display = 'none';
    el('tick').style.display = '';
    clearTimeout(back);
    back = setTimeout(rest, 4000);
  }

  el('copy').addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(function () { done(true); }, function () { done(oldCopy()); });
    } else {
      done(oldCopy());
    }
  });
  window.addEventListener('hashchange', show);
  show();
})();
