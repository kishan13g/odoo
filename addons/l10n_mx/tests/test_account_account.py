from odoo import Command
from odoo.tests import tagged

from odoo.addons.l10n_mx.tests.common import TestMxCommon


@tagged('post_install_l10n', 'post_install', '-at_install')
class TestAccountAccount(TestMxCommon):

    def test_create_account_without_code(self):
        """Test that creating an account without code assigns the credit tag."""
        account = self.env['account.account'].create({
            'name': "Test account",
            'account_type': 'liability_current',
            'company_ids': [Command.link(self.company_data['company'].id)]
        })

        self.assertFalse(account.code)
        self.assertEqual(account.tag_ids, self.env.ref('l10n_mx.tag_credit_balance_account'))
