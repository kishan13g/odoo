# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import fields, models


class PartnerToList(models.TransientModel):
    """todo: maybe integrate in 'mailing.contact.to.list'"""
    _name = 'res.partner.to.list'
    _description = "Add Contacts to Mailing List"

    partner_ids = fields.Many2many('res.partner', string='Contacts')
    mailing_list_id = fields.Many2one('mailing.list', string='Mailing List', required=True)

    def action_add_contacts(self):
        """Add contacts to the mailing list and go to the list."""
        contacts = self.env['mailing.contact']._from_partners(self.partner_ids)
        return self.env['mailing.contact.to.list'].create({
            'mailing_list_id': self.mailing_list_id.id,
            'contact_ids': contacts.ids,
        }).action_add_contacts()
