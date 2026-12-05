import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrder, publicOrder } from '../lib/order-core.js';

const valid = {
  email: 'test@example.com', firstName: 'Taylor', lastName: 'Example',
  address: '123 Test Street', city: 'Austin', state: 'Texas', zip: '78701',
  country: 'United States', delivery: 'standard', promo: 'GULMARA10',
  items: [{ id: 'linen-blazer', size: 'M', color: 0, qty: 2 }]
};

test('the server calculates totals from its catalog', () => {
  const order = createOrder({ ...valid, items: [{ ...valid.items[0], price: 1 }] });
  assert.equal(order.subtotal, 9998);
  assert.equal(order.discount, 1000);
  assert.equal(order.shipping, 0);
  assert.equal(order.total, 8998);
  assert.equal(order.currency, 'INR');
  assert.match(order.id, /^MF-[A-F0-9]{32}$/);
});

test('invalid variants and quantities cannot create orders', () => {
  assert.throws(() => createOrder({ ...valid, items: [{ id: 'unknown', size: 'M', color: 0, qty: 1 }] }));
  assert.throws(() => createOrder({ ...valid, items: [{ id: 'linen-blazer', size: 'XXL', color: 0, qty: 1 }] }));
  assert.throws(() => createOrder({ ...valid, items: [{ id: 'linen-blazer', size: 'M', color: 0, qty: 99 }] }));
});

test('receipt data excludes contact and street address', () => {
  const receipt = publicOrder(createOrder(valid));
  assert.equal(receipt.firstName, 'Taylor');
  assert.equal(receipt.customer, undefined);
  assert.equal(JSON.stringify(receipt).includes(valid.email), false);
  assert.equal(JSON.stringify(receipt).includes(valid.address), false);
});
