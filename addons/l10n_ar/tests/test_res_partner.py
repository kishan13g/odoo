from odoo.tests.common import TransactionCase, tagged


@tagged('post_install_l10n', 'post_install', '-at_install')
class TestResPartner(TransactionCase):

    def test_l10n_ar_is_company(self):
        """Check that `is_company` is computed correctly for AR and non-AR partners."""
        ar_id = self.env.ref('base.ar').id
        us_id = self.env.ref('base.us').id
        ar_company, ar_person_1, ar_person_2, foreign_company, foreign_person = self.env['res.partner'].create([
            {
                'name': "AR Company",
                'country_id': ar_id,
                'vat': '30-71429569-8',  # CUIT, prefix associated to companies
            },
            {
                'name': "AR Person case 1",
                'country_id': ar_id,
                'vat': '20-05536168-2',  # CUIT, prefix not associated to companies
            },
            {
                'name': "AR Person case 2",
                'country_id': ar_id,
                'additional_identifiers': {'AR_DNI': '20123456'},
            },
            {
                'name': "Foreign Company",
                'country_id': us_id,
                'vat': '1234567890',
            },
            {
                'name': "Foreign Person",
                'country_id': us_id,
                'additional_identifiers': {'FOREIGN_ID': '1234567890'},
            },
        ])
        self.assertTrue(ar_company.is_company)
        self.assertFalse(ar_person_1.is_company)
        self.assertFalse(ar_person_2.is_company)
        self.assertTrue(foreign_company.is_company)
        # A foreign person identified only by a FOREIGN_ID (passport-like document) has no `vat`,
        # so the base heuristic correctly classifies them as a person, not a company.
        self.assertFalse(foreign_person.is_company)
