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
  'gold-hoops': 1499,
  'cropped-trench': 5499,
  'knit-cardigan': 3299,
  'satin-midi-dress': 4299,
  'pleated-midi-skirt': 2899,
  'linen-coord': 4999,
  'denim-jacket': 3799,
  'oxford-shirt': 2699,
  'knit-sweater': 3499,
  'linen-shirt': 2499,
  'utility-overshirt': 3999,
  'straight-denim': 3299,
  'weekend-chinos': 2899,
  'mini-shoulder-bag': 2899,
  'canvas-weekender': 3499,
  'silk-scarf': 1499,
  'leather-belt': 1799,
  'chain-pendant': 1599,
  'woven-bucket-hat': 1299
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
  'gold-hoops': ['One size'],
  'cropped-trench': ['XS','S','M','L'],
  'knit-cardigan': ['XS','S','M','L'],
  'satin-midi-dress': ['XS','S','M','L'],
  'pleated-midi-skirt': ['XS','S','M','L'],
  'linen-coord': ['XS','S','M','L'],
  'denim-jacket': ['XS','S','M','L'],
  'oxford-shirt': ['S','M','L','XL'],
  'knit-sweater': ['S','M','L','XL'],
  'linen-shirt': ['S','M','L','XL'],
  'utility-overshirt': ['S','M','L','XL'],
  'straight-denim': ['S','M','L','XL'],
  'weekend-chinos': ['S','M','L','XL'],
  'mini-shoulder-bag': ['One size'],
  'canvas-weekender': ['One size'],
  'silk-scarf': ['One size'],
  'leather-belt': ['One size'],
  'chain-pendant': ['One size'],
  'woven-bucket-hat': ['One size']
});

const colorCounts = Object.freeze({
  'linen-blazer': 2, 'everyday-shirt': 2, 'minimalist-dress': 2,
  'wide-leg-trouser': 2, 'cotton-tee': 3, 'tailored-jacket': 2,
  'relaxed-trouser': 2, 'knit-polo': 2, 'leather-tote': 2,
  'crossbody-bag': 2, 'classic-sunglasses': 2, 'gold-hoops': 1,
  'cropped-trench': 2, 'knit-cardigan': 2, 'satin-midi-dress': 2,
  'pleated-midi-skirt': 2, 'linen-coord': 2, 'denim-jacket': 2,
  'oxford-shirt': 2, 'knit-sweater': 2, 'linen-shirt': 2,
  'utility-overshirt': 2, 'straight-denim': 2, 'weekend-chinos': 2,
  'mini-shoulder-bag': 1, 'canvas-weekender': 1, 'silk-scarf': 1,
  'leather-belt': 1, 'chain-pendant': 1, 'woven-bucket-hat': 1
});

function requiredText(value, label, max = 120) {
  if (typeof value !== 'string' || value.trim().length < 2 || value.trim().length > max) {
    throw new Error(`Enter a valid ${label}.`);
  }
  return value.trim();
}

export function priceCart(input, { productOverrides = [], coupons = [] } = {}) {
  if (!input || typeof input !== 'object') throw new Error('Invalid order.');
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 30) {
    throw new Error('Your bag must contain 1 to 30 items.');
  }
  const managed = new Map(productOverrides.map(product => [product.id, product]));
  const items = input.items.map(item => {
    if (!item || typeof item.id !== 'string') throw new Error('Your bag contains an unavailable item.');
    const override = managed.get(item.id);
    if (override?.active === false || (!override && !Object.hasOwn(catalog, item.id))) throw new Error('Your bag contains an unavailable item.');
    const itemSizes = override?.sizes ?? sizes[item.id];
    const itemColors = override?.colors?.length ?? colorCounts[item.id];
    const price = override?.price ?? catalog[item.id];
    if (!Array.isArray(itemSizes) || !itemSizes.includes(item.size)) throw new Error('Choose a valid size.');
    if (!Number.isInteger(item.color) || item.color < 0 || item.color >= itemColors) throw new Error('Choose a valid color.');
    if (!Number.isInteger(item.qty) || item.qty < 1 || item.qty > 10) throw new Error('Choose a quantity from 1 to 10.');
    return { id: item.id, size: item.size, color: item.color, qty: item.qty, unitPrice: price };
  });
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  const code = String(input.promo || '').trim().toUpperCase();
  const coupon = code ? coupons.find(rule => rule.code === code) ?? (code === 'GULMARA10' ? { code, kind: 'percent', value: 10, minSubtotal: 0, active: true } : null) : null;
  if (code && (!coupon || !coupon.active || (coupon.expiresAt && Date.parse(coupon.expiresAt) < Date.now()) || subtotal < (coupon.minSubtotal || 0))) throw new Error('This coupon is unavailable for this bag.');
  const discount = coupon ? Math.min(subtotal, coupon.kind === 'fixed' ? coupon.value : Math.round(subtotal * coupon.value / 100)) : 0;
  const delivery = input.delivery === 'express' ? 'Express' : 'Standard';
  const shipping = delivery === 'Express' ? 399 : subtotal - discount >= 4999 ? 0 : 199;
  const total = subtotal - discount + shipping;
  return { items, subtotal, discount, shipping, delivery, total, coupon: coupon && { code: coupon.code, kind: coupon.kind, value: coupon.value, minSubtotal: coupon.minSubtotal || 0 } };
}

export function createOrder(input, options = {}) {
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
  const { items, subtotal, discount, shipping, delivery, total, coupon } = priceCart(input, options);
  return {
    id: `MF-${randomBytes(16).toString('hex').toUpperCase()}`,
    currency: 'INR',
    date: new Date().toISOString(),
    status: 'pending',
    customer,
    items,
    subtotal,
    discount,
    couponCode: coupon?.code || null,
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
