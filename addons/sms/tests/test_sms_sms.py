# Part of Odoo. See LICENSE file for full copyright and licensing details.

from unittest.mock import patch

from odoo.tests import tagged
from odoo.addons.sms.tests.common import SMSCommon


@tagged('-at_install', 'post_install')
class TestSmsSms(SMSCommon):

    def test_process_queue_multi_company(self):
        """Regression: _process_queue must not fail when the SMS queue contains
        messages belonging to different companies.

        Before the fix, _process_queue called _send() directly, skipping send()
        and its _split_by_api() step. That caused _send() to call
        _get_sms_company() on the whole batch, potentially returning a
        multi-company recordset that would fail company.ensure_one().
        """
        company_a = self.env.company
        company_b = self.env['res.company'].sudo().create({'name': 'Test Company B'})

        # Create mail.message records linked to each company so that
        # sms.sms._get_sms_company() returns two distinct companies for the batch.
        msg_a = self.env['mail.message'].sudo().create({
            'message_type': 'comment',
            'body': 'Message for company A',
            'record_company_id': company_a.id,
        })
        msg_b = self.env['mail.message'].sudo().create({
            'message_type': 'comment',
            'body': 'Message for company B',
            'record_company_id': company_b.id,
        })

        sms_records = self.env['sms.sms'].sudo().create([
            {
                'number': '+32456000001',
                'body': 'SMS A',
                'mail_message_id': msg_a.id,
            },
            {
                'number': '+32456000002',
                'body': 'SMS B',
                'mail_message_id': msg_b.id,
            },
        ])

        with self.mockSMSGateway(), \
                patch.object(type(self.env['ir.cron']), '_commit_progress', return_value=float('inf')):
            # Before the fix this raised "ValueError: Expected singleton: res.company(1, 2)"
            self.env['sms.sms']._process_queue()

        # Both SMS must have been processed (state advanced from 'outgoing')
        self.assertTrue(
            all(s.state != 'outgoing' for s in sms_records),
            f'Expected all SMS to be processed, got states: {sms_records.mapped("state")}',
        )
