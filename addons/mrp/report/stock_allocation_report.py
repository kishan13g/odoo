from odoo import models


class StockAllocationReport(models.AbstractModel):
    _inherit = 'stock.allocation.report'

    def _get_doc(self, res_model, id):
        if res_model == 'mrp.production':
            return self.env['mrp.production'].search([
                ('id', 'in', [id]),
                ('state', '!=', 'cancel'),
            ])
        return super()._get_doc(res_model, id)

    def _get_moves(self, record):
        if record._name == 'mrp.production':
            return record.move_finished_ids.filtered(
                lambda m: m.product_id.is_storable and m.state != 'cancel'
            )
        return super()._get_moves(record)
