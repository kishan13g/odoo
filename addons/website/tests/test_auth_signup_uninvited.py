# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.tests import common, HttpCase, tagged


@tagged('-at_install', 'post_install')
class TestAuthSignupUninvited(common.TransactionCase):

    def test_01_auth_signup_uninvited(self):
        self.env['website'].browse(1).auth_signup_uninvited = 'b2c'
        config = self.env['res.config.settings'].create({})
        self.assertEqual(config.auth_signup_uninvited, 'b2c')


@tagged("post_install", "-at_install")
class TestAuthSignupWarning(HttpCase):

    def test_signup_form_for_logged_in_user(self):
        self.start_tour('/web/signup', 'signup_for_logged_in_user', login='admin')

    def test_signup_form_for_public_user(self):
        self.start_tour('/web/signup', 'signup_for_public_user', login=None)

    def test_login_form_for_logged_in_user(self):
        self.start_tour('/web/login', 'login_for_logged_in_user', login='admin')

    def test_login_form_for_public_user(self):
        self.start_tour('/web/login', 'login_for_public_user', login=None)

    def test_auth_signup_warning_hidden_in_edit_mode(self):
        self.start_tour(self.env['website'].get_client_action_url('/web/signup'), 'auth_signup_warning_hidden_in_edit_mode', login='admin')

    def test_auth_login_warning_hidden_in_edit_mode(self):
        self.start_tour(self.env['website'].get_client_action_url('/web/login'), 'auth_login_warning_hidden_in_edit_mode', login='admin')
