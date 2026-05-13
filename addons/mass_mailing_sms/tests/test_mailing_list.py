# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.addons.mass_mailing.models.mailing_contact import MAX_FROM_PARTNERS
from odoo.addons.mass_mailing.tests.common import ContactFromPartnerCommon
from odoo.addons.mass_mailing_sms.tests.common import MassSMSCommon
from odoo.tests import tagged, Form, RecordCapturer, users, warmup

MOBILE_1, MOBILE_2, MOBILE_3 = '+32456998877', '+32456000000', '32456999999'


@tagged('at_install', '-post_install')  # LEGACY at_install
class TestMailingListSms(MassSMSCommon):

    @classmethod
    def setUpClass(cls):
        super(TestMailingListSms, cls).setUpClass()
        cls._create_mailing_list()

    @users('user_marketing')
    def test_mailing_list_action_send_sms(self):
        sms_ctx = self.mailing_list_1.action_send_mailing_sms().get('context', {})
        form = Form(self.env['mailing.mailing'].with_context(sms_ctx))
        form.sms_subject = 'Test SMS'
        form.body_plaintext = 'Test sms body'
        sms = form.save()
        # Check that mailing model and mailing list are set properly
        self.assertEqual(
                    sms.mailing_model_id, self.env['ir.model']._get('mailing.list'),
                    'Should have correct mailing model set')
        self.assertEqual(sms.contact_list_ids, self.mailing_list_1, 'Should have correct mailing list set')
        self.assertEqual(sms.mailing_type, 'sms', 'Should have correct mailing_type')


@tagged('at_install', '-post_install')
class TestMailingContactFromPartnersSMS(MassSMSCommon, ContactFromPartnerCommon):

    @users('user_marketing')
    @warmup
    def test_from_partners_sms_create_or_link_simple(self):
        partner_1, partner_2 = self.env['res.partner'].create([
            {'name': 'Kate', 'phone': MOBILE_1},
            {'name': 'Noah', 'email': 'noah@test.example.com', 'phone': MOBILE_2},
        ])
        contact = self.env['mailing.contact'].create([
            {'name': 'Kate', 'mobile': MOBILE_1},
        ])

        self._assert_no_new_contact(partner_1, contact, query_count=8)
        self._assert_no_new_contact(partner_1, contact, query_count=2, msg="Should be less as already linked.")

        # create new: mobile copied from partner.phone
        new_contact = self._assert_new_contacts(partner_2, query_count=9)
        self.assertEqual(new_contact.mobile, partner_2.phone)

    @users('user_marketing')
    @warmup
    def test_from_partners_sms_no_link_incompatible(self):
        partner_1, partner_2 = self.env['res.partner'].create([
            {'name': 'Liam', 'email': 'liam@test.example.com', 'phone': MOBILE_1},
            {'name': 'Dave', 'phone': MOBILE_2},
        ])
        contact_1, contact_2, contact_3 = self.env['mailing.contact'].create([
            {'name': 'Liam', 'email': 'liam@test.example.com', 'mobile': MOBILE_3},
            {'name': 'Dave', 'mobile': MOBILE_2},
            {'name': 'Dave Duplicate', 'mobile': MOBILE_2},
        ])
        self._assert_new_contacts(partner_1, contact_1, query_count=10)
        self._assert_new_contacts(partner_2, contact_2 | contact_3, query_count=10)

    @users('user_marketing')
    @warmup
    def test_from_partners_sms_mixed_many(self):
        """Test performance, see `TestMailingContactFromPartners.test_from_partners_mixed_many`."""
        self.assertFalse(MAX_FROM_PARTNERS % 2, "test written for even number")
        email_vals = [
            {'name': f'Email {i}', 'email': f'sms_perf_{i}@test.example.com'}
            for i in range(MAX_FROM_PARTNERS)
        ]
        phone_vals = [
            {'name': f'Phone {i}', 'phone': f'+3249{i:07d}'}
            for i in range(MAX_FROM_PARTNERS)
        ]
        all_partners = self.env['res.partner'].create(email_vals + phone_vals)
        email_partners_half = all_partners[:MAX_FROM_PARTNERS // 2]
        phone_partners_half = all_partners[MAX_FROM_PARTNERS:MAX_FROM_PARTNERS + MAX_FROM_PARTNERS // 2]
        contacts = self.env['mailing.contact'].create(
            email_vals[:MAX_FROM_PARTNERS // 2]
            + [{'name': vals['name'], 'mobile': vals['phone']} for vals in phone_vals[:MAX_FROM_PARTNERS // 2]]
        )

        # All MAX_FROM_PARTNERS matchable: half via email_normalized, half via phone_sanitized
        self._assert_no_new_contact(email_partners_half | phone_partners_half, contacts, query_count=8)

        # After linking, new_partners are the only unmatched ones (= MAX_FROM_PARTNERS, no error)
        all_partners.invalidate_recordset()
        contacts.invalidate_recordset()
        with RecordCapturer(self.env['mailing.contact']) as capture, self.assertQueryCount(9):
            result = self.env['mailing.contact']._from_partners(all_partners)

        self.assertEqual(len(result), len(all_partners))
        self.assertEqual(result.partner_id, all_partners)
        self.assertEqual(capture.records, result - contacts)
        self.assertEqual(len(capture.records), MAX_FROM_PARTNERS)
