# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.addons.account.tests.common import AccountTestInvoicingCommon
from odoo.tests import tagged
from odoo import fields, Command


@tagged('post_install_l10n', 'post_install', '-at_install')
class TestAccountSK(AccountTestInvoicingCommon):

    @classmethod
    def setUpClass(cls, chart_template_ref='sk'):
        super().setUpClass(chart_template_ref=chart_template_ref)

        cls.currency_usd = cls.env.ref('base.USD')
        cls.invoice_a = cls.env['account.move'].create({
            'move_type': 'out_invoice',
            'invoice_date': '2024-07-10',
            'currency_id': cls.currency_usd.id,
            'invoice_line_ids': [Command.create({
                'quantity': 1.0,
                'price_unit': 1000.0,
            })],
        })

    def test_sk_taxable_supply_date_updates_when_reversing_invoice(self):
        self.invoice_a.taxable_supply_date = '2024-03-31'
        self.invoice_a.partner_id = self.partner_a
        self.invoice_a.action_post()
        reversal_wizard = self.env['account.move.reversal'].with_context(
            active_model='account.move',
            active_ids=self.invoice_a.ids
        ).create({
            'date': '2024-07-15',
            'reason': 'Test',
            'journal_id': self.invoice_a.journal_id.id,
        })
        action = reversal_wizard.reverse_moves()
        refund_move = self.env['account.move'].browse(action['res_id'])
        self.assertEqual(refund_move.taxable_supply_date, fields.Date.to_date('2024-07-15'))
        self.assertEqual(refund_move.date, fields.Date.to_date('2024-07-15'))
