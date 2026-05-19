# Part of Odoo. See LICENSE file for full copyright and licensing details.

from freezegun import freeze_time

from odoo import Command
from odoo.tests import HttpCase
from odoo.tests.common import tagged

from datetime import date


@tagged('post_install', '-at_install')
class TestHrLeaveTypeTour(HttpCase):
    @freeze_time('01/17/2022')
    def test_hr_leave_type_tour(self):
        """
        Test Time Off multi company rule defined in hr_holidays_security for hr_leave_type.
        The available leave types are the ones whose:
            - Company is one of the selected companies.
            - Company is false but whose country is one the countries of the selected companies.
            - Company is false and country is false

        Define:
            - 2 Companies: company_1 and company_2
            - 3 Leave Types:
                * leave_type_1 whose country is set to the country of company_1.
                * leave_type_2 whose company is set to company_2.
                * leave_type_3 whose country and company are both False.

        leave_type_1 will be available if company_1 is one of the selected companies.
        leave_type_2 will be available if company_2 is one of the selected companies.
        leave_type_3 will always be available.
        """
        admin_user = self.env.ref('base.user_admin')
        admin_user.write({
            'email': 'mitchell.admin@example.com',
        })
        admin_employee = admin_user.employee_id
        HRLeave = self.env['hr.leave']
        date_from = date(2022, 1, 17)
        date_to = date(2022, 1, 18)
        leaves_on_freeze_date = HRLeave.search([
            ('date_from', '>=', date_from),
            ('date_to', "<=", date_to),
            ('employee_id', '=', admin_employee.id)
        ])
        leaves_on_freeze_date.sudo().unlink()
        company_1 = self.env.company
        company_1.name = 'company_1'
        company_2 = self.env['res.company'].create({'name': 'company_2'})
        self.env["res.users"].browse(2).write({
            "company_ids": [Command.clear(), Command.link(company_1.id), Command.link(company_2.id)]
        })

        leave_type = self.env['hr.leave.type'].with_user(admin_user)

        leave_type.create({
            'name': 'leave_type_1',
            'requires_allocation': False,
            'leave_validation_type': 'hr',
            'country_id': company_1.country_id.id
        })
        leave_type.create({
            'name': 'leave_type_2',
            'requires_allocation': False,
            'leave_validation_type': 'hr',
            'company_id': company_2.id
        })
        leave_type.create({
            'name': 'leave_type_3',
            'requires_allocation': False,
            'leave_validation_type': 'hr'
        })
        self.start_tour('/web', 'hr_leave_type_tour', login="admin")

    def test_hr_leave_display_name_after_company_country_change(self):
        """
        Computing the display name of a leave should not raise the multi company
        rule AccessError if the company's country has been changed or unset
        after the leave type was created with that country.
        """
        admin_user = self.env.ref('base.user_admin')
        admin_employee = self.env['hr.employee'].search([
            ('user_id', '=', admin_user.id),
            ('company_id', '=', admin_user.company_id.id)
        ])

        country = self.env.ref('base.us')
        admin_user.company_id.country_id = country

        leave_type = self.env['hr.leave.type'].with_user(admin_user).create({
            'name': 'Gone Fishing',
            'time_type': 'leave',
            'leave_validation_type': 'no_validation',
            'requires_allocation': False
        })

        self.assertEqual(leave_type.country_id, country)

        leave = self.env['hr.leave'].with_user(admin_user).create({
            'holiday_status_id': leave_type.id,
            'employee_id': admin_employee.id,
            'request_date_from': '2026-05-12',
            'request_date_to': '2026-05-13',
        })

        admin_user.company_id.country_id = False
        # ensure record rule check / data isn't cached
        self.env.flush_all()
        self.env.invalidate_all()
        self.env.registry.clear_cache()

        restricted_env = self.env(user=admin_user)
        leave.with_env(restricted_env).read(['display_name'])
