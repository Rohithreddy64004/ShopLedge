'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

function makeProduct(stock, reserved) {
  return {
    id: 7,
    sku: 'SKU-7',
    name: 'Test Rice',
    category: 'Grains',
    unit: 'kg',
    hsn: '1006',
    price: 50,
    stock: stock,
    reserved: reserved,
    reorderLevel: 2
  };
}

function makeLineItem(product, qty) {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    hsn: product.hsn,
    price: product.price,
    qty: qty
  };
}

function makeOrderDb() {
  var product = makeProduct(5, 2);
  var item = makeLineItem(product, 2);
  return {
    products: [product],
    orders: [{
      id: 1001,
      date: '01/02/2022',
      customer: 'Walk-in',
      customerId: null,
      paymentMode: 'cash',
      status: 'pending',
      items: [item],
      coupon: '',
      subtotal: 100,
      discount: 0,
      tax: 5,
      total: 105
    }]
  };
}

test('inventory.check allows qty equal to sellable stock', function () {
  var product = makeProduct(1, 0);
  var result = inventory.check([product], [makeLineItem(product, 1)]);

  assert.deepEqual(result, { ok: true });
});

test('CURRENT BEHAVIOUR: inventory.check rejects qty 2 when sellable stock is 1', function () {
  var product = makeProduct(1, 0);
  var result = inventory.check([product], [makeLineItem(product, 2)]);

  assert.equal(result.ok, false);
  assert.equal(result.msg, 'Test Rice is out of stock (1 sellable available)');
});

test('inventory.check rejects qty 0 when sellable stock is 1', function () {
  var product = makeProduct(1, 0);
  var result = inventory.check([product], [makeLineItem(product, 0)]);

  assert.equal(result.ok, false);
});

test('stock 4 reserved 3 leaves one sellable unit that qty 1 can pass', function () {
  var product = makeProduct(4, 3);
  var result = inventory.check([product], [makeLineItem(product, 1)]);

  assert.equal(inventory.getSellableStock(product), 1);
  assert.equal(result.ok, true);
});

test('reserve then cancel restores route-shaped order stock', function () {
  var db = makeOrderDb();
  var product = db.products[0];
  var item = db.orders[0].items[0];
  var before = { stock: product.stock, reserved: product.reserved };

  inventory.reserve(db.products, [item]);
  var afterReserve = { stock: product.stock, reserved: product.reserved };
  var result = orders.cancel(db, 1001, 'characterization');
  var afterCancel = { stock: product.stock, reserved: product.reserved };

  assert.equal(result.ok, true);
  assert.deepEqual(before, { stock: 5, reserved: 2 });
  assert.deepEqual(afterReserve, { stock: 3, reserved: 2 });
  assert.deepEqual(afterCancel, { stock: 5, reserved: 2 });
});


test('FIX EXPECTATION: inventory.check allows exact sellable quantity but rejects zero and excess', function () {
  var oneUnit = makeProduct(1, 0);
  assert.equal(inventory.check([oneUnit], [makeLineItem(oneUnit, 1)]).ok, true);
  assert.equal(inventory.check([oneUnit], [makeLineItem(oneUnit, 2)]).ok, false);
  assert.equal(inventory.check([oneUnit], [makeLineItem(oneUnit, 0)]).ok, false);

  var reserved = makeProduct(4, 3);
  assert.equal(inventory.getSellableStock(reserved), 1);
  assert.equal(inventory.check([reserved], [makeLineItem(reserved, 1)]).ok, true);
  assert.equal(inventory.check([reserved], [makeLineItem(reserved, 2)]).ok, false);

  var repeated = makeProduct(4, 1);
  var repeatedLines = [makeLineItem(repeated, 2), makeLineItem(repeated, 2)];
  assert.equal(inventory.check([repeated], repeatedLines).ok, false);
});

test('FIX EXPECTATION: cancelling restores stock once and preserves reserved units', function () {
  var db = makeOrderDb();
  var product = db.products[0];
  var item = db.orders[0].items[0];

  assert.deepEqual({ stock: product.stock, reserved: product.reserved }, { stock: 5, reserved: 2 });
  inventory.reserve(db.products, [item]);
  assert.deepEqual({ stock: product.stock, reserved: product.reserved }, { stock: 3, reserved: 2 });

  var first = orders.cancel(db, 1001, 'fix expectation');
  assert.equal(first.ok, true);
  assert.deepEqual({ stock: product.stock, reserved: product.reserved }, { stock: 5, reserved: 2 });

  var second = orders.cancel(db, 1001, 'second cancellation');
  assert.equal(second.ok, false);
  assert.deepEqual({ stock: product.stock, reserved: product.reserved }, { stock: 5, reserved: 2 });
});
