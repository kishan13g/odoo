from odoo import fields, models


class ProjectTask(models.Model):
    _inherit = 'project.task'

    # Used to submit tasks from a contact form
    partner_name = fields.Char(string='Customer Name', related="partner_id.name", store=True, readonly=False, tracking=False)
    partner_company_name = fields.Char(string='Company Name', related="partner_id.company_name", store=True, readonly=False, tracking=False)
<<<<<<< 729090fb2d526deefe52e5bcba3f8b3fc535ebd9
||||||| d3eebbd1c27e8a039bb55cdf2a82d464e06ffa8c

    @api.depends('partner_id.phone', 'partner_id.mobile')
    def _compute_partner_phone(self):
        for task in self:
            task.partner_phone = task.partner_id.mobile or task.partner_id.phone or False

    def _inverse_partner_phone(self):
        for task in self:
            if task.partner_id:
                if task.partner_id.mobile or not task.partner_id.phone:
                    task.partner_id.mobile = task.partner_phone
                else:
                    task.partner_id.phone = task.partner_phone
=======

    @api.depends('partner_id.phone', 'partner_id.mobile')
    def _compute_partner_phone(self):
        for task in self:
            task.partner_phone = task.partner_id.mobile or task.partner_id.phone or False

    def _inverse_partner_phone(self):
        for task in self:
            if task.partner_id:
                partner = task.partner_id.sudo()
                if partner.mobile or not partner.phone:
                    partner.mobile = task.partner_phone
                else:
                    partner.phone = task.partner_phone
>>>>>>> 2fdf9a0a5aa525d3b66b8100a58023b67efeb189
