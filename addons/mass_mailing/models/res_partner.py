# -*- coding: utf-8 -*-
# Part of Odoo. See LICENSE file for full copyright and licensing details.

import json

from odoo import api, fields, models


class ResPartner(models.Model):
    _inherit = 'res.partner'
    _mailing_enabled = True

    mailing_contact_ids = fields.One2many('mailing.contact', 'partner_id', string="Contacts")
    mailing_contact_id = fields.Many2one('mailing.contact', compute='_compute_mailing_contact_id', string="Contact")

    @api.depends('mailing_contact_id')
    def _compute_mailing_contact_id(self):
        for partner in self:
            partner.mailing_contact_id = partner.mailing_contact_ids[0] if partner.mailing_contact_ids else None

    def action_add_to_mailing_list(self):
        ctx = dict(self.env.context, default_partner_ids=self.ids)
        action = self.env["ir.actions.actions"]._for_xml_id("mass_mailing.res_partner_to_list_action")
        action['view_mode'] = 'form'
        action['target'] = 'new'
        action['context'] = ctx | json.loads(action['context'])

        return action
