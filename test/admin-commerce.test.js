import test from 'node:test';
import assert from 'node:assert/strict';
import { priceCart } from '../api/order-core.js';
import { validateProduct, validateCoupon } from '../api/admin.js';

const bag = { items: [{ id: 'everyday-shirt', size: 'M', color: 0, qty: 2 }], delivery: 'standard' };

test('managed prices and coupons determine the server quote', () => {
  const options = {
    productOverrides: [{ id: 'everyday-shirt', price: 3000, sizes: ['M'], colors: ['#ffffff'], active: true }],
    coupons: [{ code: 'SAVE500', kind: 'fixed', value: 500, minSubtotal: 5000, active: true }]
  };
  const quote = priceCart({ ...bag, promo: 'SAVE500' }, options);
  assert.equal(quote.subtotal, 6000);
  assert.equal(quote.discount, 500);
  assert.equal(quote.shipping, 0);
  assert.equal(quote.total, 5500);
  assert.throws(() => priceCart({ ...bag, promo: 'SAVE500' }, { ...options, coupons: [{ ...options.coupons[0], active: false }] }), /unavailable/);
});

test('hidden products cannot be ordered', () => {
  assert.throws(() => priceCart(bag, { productOverrides: [{ id: 'everyday-shirt', active: false }] }), /unavailable/);
});

test('admin product validation requires matching photos and valid prices', () => {
  const product = { id: 'new-shirt', name: 'New Shirt', category: 'Men', type: 'Tops', description: 'A comfortable shirt for everyday wear.', price: 1999, sizes: ['M'], colors: ['#ffffff'], images: ['assets/products/oxford-shirt-0.jpg'], badge: '', active: true };
  assert.equal(validateProduct(product).images.length, 1);
  assert.throws(() => validateProduct({ ...product, images: [] }), /photo/);
  assert.throws(() => validateProduct({ ...product, price: -1 }), /price/);
  assert.throws(() => validateProduct({ ...product, images: ['javascript:alert(1)'] }), /image/);
});

test('coupon validation rejects invalid discounts', () => {
  assert.throws(() => validateCoupon({ code: 'BAD', kind: 'percent', value: 101, minSubtotal: 0 }), /discount value/);
  assert.equal(validateCoupon({ code: 'save20', kind: 'percent', value: 20, minSubtotal: 0 }).code, 'SAVE20');
});
