# Part of Odoo. See LICENSE file for full copyright and licensing details.
from odoo import models


class SaleOrder(models.Model):

    _inherit = 'sale.order'

    def _get_simplified_journal(self):
        # Retieve the simplified journal or create it if it doesn't exist.
        journal_id = self.env["ir.config_parameter"].sudo().search([('key', '=', 'l10n_es_ecommerce.default_simplified_journal_id')], limit=1)

        if journal_id:
            journal = self.env['account.journal'].browse(int(journal_id)).exists()
            if journal:
                return journal

        # No está configurado o fue borrado — buscar o crear
        journal = self.env['account.journal'].search([('code', '=', 'SINV')], limit=1)
        if not journal:
            journal = self.env['account.journal'].sudo().create({
                'name': 'Simplified Journal',
                'code': 'SINV',
                'type': 'sale',
                'sequence': 99,
                'alias_name': 'sale_simplified',
            })
            # Guardar para no volver a crearlo
            self.env['ir.config_parameter'].sudo().set_int('l10n_es_ecommerce.default_simplified_journal_id', journal.id)

        return journal

    def _create_account_invoices(self, invoice_vals_list):
        res = super()._create_account_invoices(invoice_vals_list)
        simplified_invoice_limit = self.env['ir.config_parameter'].sudo().search([('key', '=', 'l10n_es_ecommerce.simplified_invoice_limit')], limit=1)
        try:
            threshold_amount = float(simplified_invoice_limit.value)
        except (ValueError, TypeError):
            threshold_amount = 400.0
        for move in res:
            if move.country_code == 'ES' and move.amount_total < threshold_amount:
                move['journal_id'] = self._get_simplified_journal()
        return res
