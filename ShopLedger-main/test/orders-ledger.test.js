'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var orders = require('../lib/orders');
var dates = require('../lib/dates');
var ledger = require('../lib/ledger');

function makeOrdersDb() {
  return {
    orders: [
      { id: 1, date: '15/03/2022' },
      { id: 2, date: '30/01/2022' },
      { id: 3, date: '28/12/2021' }
    ]
  };
}

function makeLedgerDb() {
  return {
    customers: [{
      id: 7,
      name: 'Meera',
      openingBalance: 0,
      totalBilled: 2432.01,
      totalSettled: 1200,
      balance: 1232.01
    }],
    settlements: [],
    nextSettlementId: 501
  };
}

test('orders.list sorts mixed DD/MM/YYYY dates newest first by calendar date', function () {
  var result = orders.list(makeOrdersDb());
  assert.deepEqual(result.map(function (order) { return order.id; }), [1, 2, 3]);
});

test('orders.list applies YYYY-MM-DD from/to filters by calendar date', function () {
  var db = makeOrdersDb();
  var fromResult = orders.list(db, { from: '2022-02-01' });
  var toResult = orders.list(db, { to: '2022-02-15' });

  assert.deepEqual(fromResult.map(function (order) { return order.id; }), [1]);
  assert.deepEqual(toResult.map(function (order) { return order.id; }), [2, 3]);
});

test('CURRENT BEHAVIOUR: dates.normalizeDateKey converts picker dates and trims stored dates', function () {
  assert.equal(dates.normalizeDateKey('2022-03-15'), '15/03/2022');
  assert.equal(dates.normalizeDateKey(' 15/03/2022 '), '15/03/2022');
  assert.equal(dates.normalizeDateKey(''), '');
});

test('CURRENT BEHAVIOUR: ledger.recordSettlement handles a numeric amount as a number', function () {
  var db = makeLedgerDb();
  var result = ledger.recordSettlement(db, 7, 500, 'cash', 'counter payment');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});

test('ledger.recordSettlement converts a string amount before updating totals', function () {
  var db = makeLedgerDb();
  var result = ledger.recordSettlement(db, 7, '500', 'upi', 'JSON amount');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});

test('CURRENT BEHAVIOUR: ledger.recordSettlement rejects zero and negative amounts', function () {
  [0, -500].forEach(function (amount) {
    var db = makeLedgerDb();
    var result = ledger.recordSettlement(db, 7, amount);

    assert.equal(result.ok, false);
    assert.equal(result.error, 'Settlement amount must be greater than zero');
    assert.equal(db.customers[0].totalSettled, 1200);
    assert.equal(db.settlements.length, 0);
  });
});

test('ledger.recordSettlement rejects a non-numeric amount without changing totals', function () {
  var db = makeLedgerDb();
  var result = ledger.recordSettlement(db, 7, 'not-a-number');

  assert.equal(result.ok, false);
  assert.equal(result.error, 'Settlement amount must be greater than zero');
  assert.equal(result.customer, undefined);
  assert.equal(db.customers[0].totalSettled, 1200);
  assert.equal(db.customers[0].balance, 1232.01);
  assert.equal(db.settlements.length, 0);
});


test('FIX EXPECTATION: orders.list sorts newest first and filters by calendar date', function () {
  var db = makeOrdersDb();

  assert.deepEqual(orders.list(db).map(function (order) { return order.id; }), [1, 2, 3]);
  assert.deepEqual(
    orders.list(db, { from: '2022-02-01' }).map(function (order) { return order.id; }),
    [1]
  );
  assert.deepEqual(
    orders.list(db, { to: '2022-02-15' }).map(function (order) { return order.id; }),
    [2, 3]
  );
  assert.deepEqual(
    orders.list(db, { from: '2022-01-01', to: '2022-02-15' }).map(function (order) { return order.id; }),
    [2]
  );
});

test('FIX EXPECTATION: settlement string amounts are converted before updating totals', function () {
  var db = makeLedgerDb();
  var result = ledger.recordSettlement(db, 7, '500', 'upi');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});

test('FIX EXPECTATION: settlement rejects zero, negative, and non-numeric amounts', function () {
  [0, -500, 'not-a-number'].forEach(function (amount) {
    var db = makeLedgerDb();
    var result = ledger.recordSettlement(db, 7, amount);

    assert.equal(result.ok, false);
    assert.equal(db.customers[0].totalSettled, 1200);
    assert.equal(db.customers[0].balance, 1232.01);
    assert.equal(db.settlements.length, 0);
  });
});
