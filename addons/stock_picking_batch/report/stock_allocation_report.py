from odoo import models


class StockAllocationReport(models.AbstractModel):
    _inherit = 'stock.allocation.report'

    def _get_doc(self, res_model, id):
        if res_model == 'stock.picking.batch':
            return self.env['stock.picking.batch'].search([
                ('id', 'in', [id]),
                ('picking_type_code', '!=', 'outgoing'),
                ('state', '!=', 'cancel'),
            ])
        return super()._get_doc(res_model, id)

    def _get_moves(self, record):
        if record._name == 'stock.picking.batch':
            return record.move_ids.filtered(
                lambda m: m.product_id.is_storable and m.state != 'cancel'
            )
        return super()._get_moves(record)
