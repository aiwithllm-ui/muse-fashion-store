import { randomBytes } from 'node:crypto';

const catalog = Object.freeze({
  'linen-blazer': 4999,
  'everyday-shirt': 2499,
  'minimalist-dress': 4499,
  'wide-leg-trouser': 2999,
  'cotton-tee': 1299,
  'tailored-jacket': 3499,
  'relaxed-trouser': 3299,
  'knit-polo': 5999,
  'leather-tote': 4999,
  'crossbody-bag': 2999,
  'classic-sunglasses': 1999,
  'gold-hoops': 1499
});

const sizes = Object.freeze({
  'linen-blazer': ['XS','S','M','L'],
  'everyday-shirt': ['XS','S','M','L'],
  'minimalist-dress': ['XS','S','M','L'],
  'wide-leg-trouser': ['XS','S','M','L'],
  'cotton-tee': ['S','M','L','XL'],
  'tailored-jacket': ['S','M','L','XL'],
  'relaxed-trouser': ['S','M','L','XL'],
  'knit-polo': ['S','M','L','XL'],
  'leather-tote': ['One size'],
  'crossbody-bag': ['One size'],
  'classic-sunglasses': ['One size'],
  'gold-hoops': ['One size']
});

const colorCounts = Object.freeze({
  'linen-blazer': 2, 'everyday-shirt': 2, 'minimalist-dress': 2,
  'wide-leg-trouser': 2, 'cotton-tee': 3, 'tailored-jacket': 2,
  'relaxed-trouser': 2, 'knit-polo': 2, 'leather-tote': 2,
  'crossbody-bag': 2, 'classic-sunglasses': 2, 'gold-hoops': 1
});

function requiredText(value, label, max = 120) {
  if (typeof value !== 'string' || value.trim().length < 2 || value.trim().length > max) {
    throw new Error(`Enter a valid ${label}.`);
  }
  return value.trim();
}

export function createOrder(input) {
  if (!input || typeof input !== 'object') throw new Error('Invalid order.');
  const email = requiredText(input.email, 'email', 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email.');
  const customer = {
    firstName: requiredText(input.firstName, 'first name', 80),
    lastName: requiredText(input.lastName, 'last name', 80),
    email,
    address: requiredText(input.address, 'street address', 180),
    city: requiredText(input.city, 'city', 80),
    state: requiredText(input.state, 'state or province', 80),
    zip: requiredText(input.zip, 'postal code', 30),
    country: requiredText(input.country, 'country', 80)
  };
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 30) {
    throw new Error('Your bag must contain 1 to 30 items.');
  }
  const items = input.items.map(item => {
    if (!item || !Object.hasOwn(catalog, item.id)) throw new Error('Your bag contains an unavailable item.');
    if (!sizes[item.id].includes(item.size)) throw new Error('Choose a valid size.');
    if (!Number.isInteger(item.color) || item.color < 0 || item.color >= colorCounts[item.id]) throw new Error('Choose a valid color.');
    if (!Number.isInteger(item.qty) || item.qty < 1 || item.qty > 10) throw new Error('Choose a quantity from 1 to 10.');
    return { id: item.id, size: item.size, color: item.color, qty: item.qty, unitPrice: catalog[item.id] };
  });
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  const discount = input.promo === 'MUSE10' ? Math.round(subtotal * 0.1) : 0;
  const delivery = input.delivery === 'express' ? 'Express' : 'Standard';
  const shipping = delivery === 'Express' ? 399 : subtotal - discount >= 4999 ? 0 : 199;
  const total = subtotal - discount + shipping;
  return {
    id: `MF-${randomBytes(10).toString('hex').toUpperCase()}`,
    currency: 'INR',
    date: new Date().toISOString(),
    status: 'Demo order received',
    customer,
    items,
    subtotal,
    discount,
    shipping,
    delivery,
    total
  };
}

export function publicOrder(order) {
  return {
    id: order.id,
    currency: order.currency,
    date: order.date,
    status: order.status,
    firstName: order.customer.firstName,
    city: order.customer.city,
    country: order.customer.country,
    items: order.items.map(({id, size, color, qty, unitPrice}) => ({id, size, color, qty, unitPrice})),
    subtotal: order.subtotal,
    discount: order.discount,
    shipping: order.shipping,
    delivery: order.delivery,
    total: order.total
  };
}
