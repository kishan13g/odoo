# -*- coding: utf-8 -*-
# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import api, models


class ResUsers(models.Model):
    _inherit = 'res.users'

    def _clean_attendance_officers(self):
        attendance_officers = self.env['hr.employee'].search(
            [('attendance_manager_id', 'in', self.ids)]).attendance_manager_id
        officers_to_remove_ids = self - attendance_officers
        if officers_to_remove_ids:
            self.env.ref('hr_attendance.group_hr_attendance_officer').user_ids = [(3, user.id) for user in
                                                                               officers_to_remove_ids]

    @api.model_create_multi
    def create(self, vals_list):
        users = super().create(vals_list)
        user_has_check_in_ability_group = self.env.ref('hr_attendance.group_hr_attendance_user_has_check_in_ability', raise_if_not_found=False)
        for user in users:
            if not user.employee_id:
                continue
            user_groups = user.group_ids
            ruleset_id = bool(user.employee_id.ruleset_id)
            if ruleset_id and user_has_check_in_ability_group not in user_groups:
                user.sudo().write({'group_ids': [(4, user_has_check_in_ability_group.id)]})
            elif not ruleset_id and user_has_check_in_ability_group in user_groups:
                user.sudo().write({'group_ids': [(3, user_has_check_in_ability_group.id)]})

        return users
