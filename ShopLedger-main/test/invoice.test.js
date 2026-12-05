'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function item(id, name, sku, price, qty, hsn) {
  return { id, name, sku, price, qty, hsn, gstRate: null };
}

function invoiceSnapshot(figures) {
  return {
    subtotal: figures.subtotal,
    discount: figures.discount,
    tax: figures.tax,
    cgst: figures.cgst,
    sgst: figures.sgst,
    total: figures.total,
    rows: figures.rows.map(({ hsn, gstPercent, line, lineTax }) => ({
      hsn, gstPercent, line, lineTax
    }))
  };
}

function checkoutSnapshot(totals) {
  return {
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

const scenarios = [
  {
    name: 'CURRENT BEHAVIOUR: order #1001 uses the 5% and 12% HSN rates',
    order: {
      id: 1001,
      coupon: '',
      items: [
        item(2, 'Dal', 'DAL-001', 165, 2, '0713'),
        item(6, 'Ghee', 'DRY-001', 140, 2, '0405')
      ]
    },
    checkout: { subtotal: 610, discount: 0, tax: 50.1, total: 660.1 },
    invoice: {
      subtotal: 610, discount: 0, tax: 50.1,
      cgst: 25.05, sgst: 25.05, total: 660.1,
      rows: [
        { hsn: '0713', gstPercent: 5, line: 330, lineTax: 16.5 },
        { hsn: '0405', gstPercent: 12, line: 280, lineTax: 33.6 }
      ]
    }
  },
  {
    name: 'CURRENT BEHAVIOUR: order #1002 uses SAVE10 on subtotal before tax',
    order: {
      id: 1002,
      coupon: 'SAVE10',
      items: [
        item(1, 'Rice', 'GRN-001', 640, 1, '1006'),
        item(4, 'Sunflower oil', 'OIL-001', 190, 2, '1512')
      ]
    },
    checkout: { subtotal: 1020, discount: 102, tax: 45.9, total: 963.9 },
    invoice: {
      subtotal: 1020, discount: 102, tax: 45.9,
      cgst: 22.95, sgst: 22.95, total: 963.9,
      rows: [
        { hsn: '1006', gstPercent: 5, line: 640, lineTax: 28.8 },
        { hsn: '1512', gstPercent: 5, line: 380, lineTax: 17.1 }
      ]
    }
  },
  {
    name: 'CURRENT BEHAVIOUR: order #1004 applies the SAVE10 maximum discount cap',
    order: {
      id: 1004,
      coupon: 'SAVE10',
      items: [
        item(5, 'Groundnut oil', 'OIL-002', 1120, 2, '1508')
      ]
    },
    checkout: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5 },
    invoice: {
      subtotal: 2240, discount: 150, tax: 104.5,
      cgst: 52.25, sgst: 52.25, total: 2194.5,
      rows: [
        { hsn: '1508', gstPercent: 5, line: 2240, lineTax: 104.5 }
      ]
    }
  },
  {
    name: 'CURRENT BEHAVIOUR: order #1008 18% lines without a coupon match',
    order: {
      id: 1008,
      coupon: '',
      items: [
        item(8, 'Packaged tea', 'BEV-001', 140, 1, '0902'),
        item(12, 'Syrup', 'BEV-003', 180, 2, '2106')
      ]
    },
    checkout: { subtotal: 500, discount: 0, tax: 90, total: 590 },
    invoice: {
      subtotal: 500, discount: 0, tax: 90,
      cgst: 45, sgst: 45, total: 590,
      rows: [
        { hsn: '0902', gstPercent: 18, line: 140, lineTax: 25.2 },
        { hsn: '2106', gstPercent: 18, line: 360, lineTax: 64.8 }
      ]
    }
  }
];

for (const scenario of scenarios) {
  test(scenario.name, () => {
    const checkout = pricing.computeTotals(scenario.order.items, scenario.order.coupon);
    const invoiceFigures = invoice.computeInvoiceFigures(scenario.order);

    assert.deepEqual(checkoutSnapshot(checkout), scenario.checkout);
    assert.deepEqual(invoiceSnapshot(invoiceFigures), scenario.invoice);
  });
}

test('FIX EXPECTATION: invoice figures and printable breakdown match checkout for every modelled order', async (t) => {
  for (const scenario of scenarios) {
    await t.test('order #' + scenario.order.id, () => {
      const checkout = pricing.computeTotals(scenario.order.items, scenario.order.coupon);
      const figures = invoice.computeInvoiceFigures(scenario.order);
      const actual = {
        subtotal: figures.subtotal,
        discount: figures.discount,
        taxable: figures.taxable,
        tax: figures.tax,
        cgst: figures.cgst,
        sgst: figures.sgst,
        total: figures.total,
        lines: figures.rows.map(({ hsn, gstPercent, discount, taxable, lineTax, net }) => ({
          hsn, gstPercent, discount, taxable, lineTax, net
        }))
      };
      const expected = {
        subtotal: checkout.subtotal,
        discount: checkout.discount,
        taxable: checkout.taxable,
        tax: checkout.tax,
        cgst: checkout.cgst,
        sgst: checkout.sgst,
        total: checkout.total,
        lines: checkout.lines.map(({ hsn, gstPercent, discount, taxable, tax, net }) => ({
          hsn, gstPercent, discount, taxable, lineTax: tax, net
        }))
      };
      assert.deepEqual(actual, expected);

      const html = invoice.render(Object.assign({}, scenario.order, { total: checkout.total }));
      assert.ok(html.includes('Taxable Value'));
      assert.ok(html.includes('Taxable Subtotal (after discount)'));
      assert.ok(html.includes('CGST'));
      assert.ok(html.includes('SGST'));
      assert.ok(html.includes('₹' + checkout.total.toFixed(2)));
      assert.ok(!html.includes('Accountant Reconciliation Notice'));
      for (const line of checkout.lines) {
        assert.ok(html.includes('>' + line.gstPercent + '%</td>'));
        assert.ok(html.includes('Discount: -₹' + line.discount.toFixed(2)));
        assert.ok(html.includes('₹' + line.taxable.toFixed(2)));
      }
    });
  }
});
