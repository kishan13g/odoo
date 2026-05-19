# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import api, models


class PosPayment(models.Model):
    _inherit = 'pos.payment'

    @api.constrains('payment_method_id')
    def _check_payment_method_id(self):
        so_prepaid_payments = self.filtered('payment_method_id.use_sale_order_payment')
        super(PosPayment, self - so_prepaid_payments)._check_payment_method_id()

    def _create_payment_moves(self, is_reverse=False):
        # Skip move creation for payments already reconciled via sale order prepayment
        so_prepaid_payments = self.filtered('payment_method_id.use_sale_order_payment')
        return super(PosPayment, self - so_prepaid_payments)._create_payment_moves(is_reverse=is_reverse)
