/** Christmas at HQ: up on 1 December, down again after Twelfth Night. `?xmas=1` and `?xmas=0` show it with and without on any day. */
export function festive(now = new Date(), search = location.search) {
  const asked = new URLSearchParams(search).get('xmas');
  if (asked === '1' || asked === '0') return asked === '1';
  const month = now.getMonth(), day = now.getDate();
  return month === 11 || (month === 0 && day <= 6);
}
