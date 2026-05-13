# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import Command
import odoo.tests


class TestSnippets(odoo.tests.HttpCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.new_mailing_list = cls.env['mailing.list'].create({'name': 'test_subscribe_no_list'})
        cls.email_formatted = '"Ea-Nasir, Dilmun Goods" eanasir@urcopper.example.com'
        cls.email = "eanasir@urcopper.example.com"

    def test_subscribe_no_list(self):
        """Ensure subscription to removed/merged lists result in standalone contacts."""

        list_id = self.new_mailing_list.id
        self.new_mailing_list.unlink()

        self.assertFalse(self.env['mailing.list'].browse(list_id).exists(), 'Test assumption failed, list is not expected to exist')

        self.make_jsonrpc_request(
            '/website_mass_mailing/subscribe',
            {'list_id': list_id, 'subscription_type': 'email', 'value': self.email_formatted},
        )

        new_contact = self.env['mailing.contact'].search([('email', '=', self.email)], limit=1)
        self.assertTrue(new_contact, 'New contact should be created')
        self.assertFalse(new_contact.list_ids, 'Contact should not be in any list')

        # subscribe again
        self.make_jsonrpc_request(
            '/website_mass_mailing/subscribe',
            {'list_id': list_id, 'subscription_type': 'email', 'value': self.email_formatted},
        )

        self.assertFalse(new_contact.list_ids, 'Contact should not be in any list')

    def test_subscribe_authenticated_links_partner(self):
        """Ensure subscription as authenticated user links partner to new mailing contact."""
        other_email = "other@example.com"
        test_user = self.env['res.users'].create({
            'email': self.email_formatted,
            'group_ids': [Command.set([self.ref('base.group_portal')])],
            'name': 'Test User',
            'login': 'testuser',
            'password': 'testuser',
        })
        partner = test_user.partner_id
        self.authenticate("testuser", "testuser")
        self.make_jsonrpc_request(
            '/website_mass_mailing/subscribe',
            {'list_id': self.new_mailing_list.id, 'subscription_type': 'email', 'value': other_email},
        )
        # Enrolling neighbour
        new_contact = self.env['mailing.contact'].search([('email', '=', other_email)], limit=1)
        self.assertTrue(new_contact, 'New contact should be created')
        self.assertFalse(new_contact.partner_id)
        self.assertEqual(new_contact.list_ids, self.new_mailing_list)

        # Enrolling themselves
        self.make_jsonrpc_request(
            '/website_mass_mailing/subscribe',
            {'list_id': self.new_mailing_list.id, 'subscription_type': 'email', 'value': self.email_formatted},
        )
        new_contact = self.env['mailing.contact'].search([('email_normalized', '=', self.email)]).ensure_one()
        self.assertTrue(new_contact, 'New contact should be created')
        self.assertEqual(new_contact.partner_id, partner)
        self.assertEqual(new_contact.list_ids, self.new_mailing_list)
