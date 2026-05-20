# -*- coding: utf-8 -*-
# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import fields, models
from odoo.fields import Domain


class UomUom(models.Model):
    _inherit = 'uom.uom'

    def _domain_product_uoms(self):
        domain = []
        if self.env.context.get("product_id"):
            domain.append(Domain('product_id', '=', self.env.context['product_id']))
        if self.env.context.get("product_ids"):
            domain.append(Domain('product_id', 'in', self.env.context['product_ids']))
        return Domain.OR(domain) if domain else Domain.TRUE

    product_uom_ids = fields.One2many('product.uom', 'uom_id', string='Barcodes', domain=_domain_product_uoms)
