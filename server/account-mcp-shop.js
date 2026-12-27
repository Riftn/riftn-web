import { z } from 'zod/v3';
import { ORIGIN, SCOPE, amount, enc, findPerson, inArea, limit, media, requestId, riftnDb, stop, success, text, tool, uuid, who } from './account-mcp-kit.js';
import { only } from './account-mcp-shape.js';

/** Stores: browse, sell and follow orders. Buying is a payment, see account-mcp-pay.js. */

// The file of a digital item is never read here: buyers get it from their order.
const FIELDS = 'id,store_id,title,description,price,currency,category,images,status,stock_quantity,is_digital,condition,shipping_info,external_url,variants,created_at';
const CATEGORIES = ['digital', 'merch', 'art', 'service', 'other'];
const inTokens = (price, currency) => amount(price) * (currency === 'DHB' || !currency ? 1 : 1000);
const item = (l, full) => only({ listing_id: l.id, title: l.title, about: full ? l.description : l.description?.slice(0, 200), price_tokens: inTokens(l.price, l.currency), category: l.category, store: l.stores?.name, store_id: l.store_id, digital: l.is_digital || undefined, in_stock: l.stock_quantity,
  options: (Array.isArray(l.variants) ? l.variants : []).map(v => only({ variant_id: v.id, name: v.label, price_tokens: v.price == null ? undefined : inTokens(v.price, l.currency), in_stock: v.stock })), pictures: (Array.isArray(l.images) ? l.images : []).slice(0, full ? 10 : 1), condition: full ? l.condition : undefined, shipping: full ? l.shipping_info : undefined,
  sold_elsewhere: l.external_url, status: l.status === 'active' ? undefined : l.status, url: `${ORIGIN}/app/stores/${l.store_id}?listing=${l.id}` });

inArea('shop');
tool('riftn_shop', 'Browse the shop', 'Find things people sell on Riftn, read one item with its options, or list what one person sells. Buy with riftn_prepare_payment (shop).', {
  search: text(60).optional(), category: z.enum(CATEGORIES).optional(), listing_id: uuid.optional(), seller: who.optional(), sort: z.enum(['newest', 'cheapest', 'priciest']).default('newest'), limit, offset: z.number().int().min(0).max(5000).default(0),
}, null, async (a, ctx) => {
  const open = { ...ctx, token: '' }, { db } = await riftnDb(open), select = `store_listings?select=${FIELDS},stores(name)`;
  if (a.listing_id) {
    const [found] = await db(`${select}&id=eq.${a.listing_id}`);
    if (!found) throw stop('Item not found.');
    return success(item(found, true));
  }
  const seller = a.seller && (await findPerson(open, a.seller)).address, order = { newest: 'created_at.desc', cheapest: 'price.asc', priciest: 'price.desc' }[a.sort];
  const rows = await db(`${select}&status=eq.active&order=${order},id&limit=${a.limit}&offset=${a.offset}${a.category ? `&category=eq.${a.category}` : ''}${seller ? `&wallet_address=eq.${seller}` : ''}${a.search ? `&title=ilike.${enc(`*${a.search.replace(/[%*_(),."\\]/g, ' ')}*`)}` : ''}`);
  return success({ items: rows.map(row => item(row)), more: rows.length === a.limit });
}, { read: true, others: true, open: true, chatgpt: false });
tool('riftn_orders', 'See my orders', 'List what the person bought, or what others bought from them, with status and where to send it.', {
  side: z.enum(['bought', 'sold']).default('bought'), limit,
}, SCOPE.money, async (a, ctx) => {
  const { db } = await riftnDb(ctx), rows = await db(`store_orders?select=*,store_listings(title,images,is_digital)&${a.side === 'bought' ? 'buyer' : 'seller'}_address=eq.${ctx.wallet}&order=created_at.desc&limit=${a.limit}`);
  return success({ orders: rows.map(o => only({ order_id: o.id, item: o.store_listings?.title, option: o.variant_label, listing_id: o.listing_id, tokens: amount(o.amount), status: o.status, send_to: a.side === 'sold' ? o.shipping_address : undefined, note: o.notes, ordered_at: o.created_at, url: `${ORIGIN}/app/stores` })) });
}, { read: true, others: true });
tool('riftn_update_order', 'Mark an order as shipped or received', 'Move an order one step: the seller marks it shipped, the buyer or seller marks it completed.', {
  order_id: uuid, status: z.enum(['shipped', 'completed']),
}, SCOPE.community, async (a, ctx) => {
  const { db } = await riftnDb(ctx), [saved] = await db(`store_orders?id=eq.${a.order_id}`, 'PATCH', { status: a.status });
  if (!saved) throw stop('Order not found.');
  return success({ order_id: saved.id, status: saved.status });
}, { destructive: true, open: true, idempotent: true });
tool('riftn_sell_item', 'Sell something in my store', 'Put an item up for sale, change it, or take it down. Opens a store for the person when they have none. Prices are in Tokens. Add the file of a digital item in Riftn. Reuse request_id on retries.', {
  request_id: requestId, listing_id: uuid.optional().describe('Leave out for a new item.'), title: text(140).optional(), about: text(5000).optional(), price_tokens: z.number().positive().max(1_000_000_000).optional(), category: z.enum(CATEGORIES).optional(), pictures: z.array(media).max(10).optional(), in_stock: z.number().int().min(0).max(1_000_000).optional(),
  condition: z.enum(['new', 'like_new', 'used']).optional(), shipping: text(500).optional(), store_name: text(60).optional().describe('For a new store.'), action: z.enum(['save', 'archive', 'sold', 'resume', 'remove']).default('save'),
}, SCOPE.community, async (a, ctx) => ctx.once('listing', a.request_id, a, async () => {
  const { db } = await riftnDb(ctx), fields = only({ title: a.title, description: a.about, price: a.price_tokens, category: a.category, images: a.pictures, stock_quantity: a.in_stock, condition: a.condition, shipping_info: a.shipping });
  if (a.listing_id) {
    if (a.action !== 'save') fields.status = { archive: 'archived', sold: 'sold', resume: 'active', remove: 'deleted' }[a.action];
    if (!Object.keys(fields).length) throw stop('Say what to change.');
    const [saved] = await db(`store_listings?id=eq.${a.listing_id}&wallet_address=eq.${ctx.wallet}&select=${FIELDS}`, 'PATCH', fields);
    if (!saved) throw stop('That is not one of your items.');
    return success({ saved: true, ...item(saved, true) });
  }
  if (!a.title || !a.price_tokens) throw stop('Give the item a title and price_tokens.');
  if (!a.pictures?.length) throw stop('Add at least one picture.');
  let [store] = await db(`stores?select=id&wallet_address=eq.${ctx.wallet}&order=created_at&limit=1`);
  store ??= (await db('stores', 'POST', { wallet_address: ctx.wallet, name: a.store_name ?? 'My store' }))[0];
  const [made] = await db(`store_listings?select=${FIELDS}`, 'POST', { condition: 'new', category: 'other', is_digital: false, ...fields, store_id: store.id, wallet_address: ctx.wallet, status: 'active' });
  return success({ for_sale: true, ...item(made, true) });
}), { destructive: true, open: true, chatgpt: false });
