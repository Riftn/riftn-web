const { places, signs } = JSON.parse(document.getElementById('data').textContent);
export { places };
export async function fetch(url) {
  return new Response(signs[url] || '', { status: Object.hasOwn(signs, url) ? 200 : 404 });
}
