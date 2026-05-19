# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo.exceptions import UserError
from odoo.tests import TransactionCase, tagged


@tagged('-at_install', 'post_install')
class TestWorkEntryType(TransactionCase):

    def test_duplicate_work_entry_type_same_country(self):
        country_be = self.env.ref('base.be')
        self.env['hr.work.entry.type'].create({
            'code': 'test123',
            'name': "Test we type",
            'country_id': country_be.id,

        })
        with self.assertRaises(
            UserError,
            msg="It should not be possible to create two work entry types with the same code in the same country",
        ):
            self.env['hr.work.entry.type'].create({
                'code': 'test123',
                'name': "Test we type",
                'country_id': country_be.id,
            })

        with self.assertRaises(
            UserError,
            msg="It should not be possible to create two work entry types at the same time with the same code in the same country",
        ):
            self.env['hr.work.entry.type'].create([
                {
                    'code': 'test456',
                    'name': "Test we type",
                    'country_id': country_be.id,
                },
                {
                    'code': 'test456',
                    'name': "Test we type",
                    'country_id': country_be.id,
                },
            ])

    def test_duplicate_work_entry_type_all_countries(self):
        self.env['hr.work.entry.type'].create({
            'code': 'test123',
            'name': "Test we type",
            'country_id': False,

        })
        with self.assertRaises(
            UserError,
            msg="It should not be possible to create two work entry types with the same code for all countries",
        ):
            self.env['hr.work.entry.type'].create({
                'code': 'test123',
                'name': "Test we type",
                'country_id': False,
            })

        with self.assertRaises(
            UserError,
            msg="It should not be possible to create two work entry types at the same time with the same code for all countries",
        ):
            self.env['hr.work.entry.type'].create([
                {
                    'code': 'test456',
                    'name': "Test we type",
                    'country_id': False,
                },
                {
                    'code': 'test456',
                    'name': "Test we type",
                    'country_id': False,
                },
            ])

    def test_unique_work_entry_types(self):
        """
        No error should be raised if the work entry codes are unique per country_id
        """
        country_be = self.env.ref('base.be')
        country_us = self.env.ref('base.us')

        # creating them one by one. `self` should contain one record only
        self.env['hr.work.entry.type'].create({
            'code': 'test123',
            'name': "Test we type",
            'country_id': country_be.id,

        })
        self.env['hr.work.entry.type'].create({
            'code': 'test123',
            'name': "Test we type",
            'country_id': country_us.id,
        })
        self.env['hr.work.entry.type'].create({
            'code': 'test123',
            'name': "Test we type",
            'country_id': False
        })

        # creating them in batch. `self` should have multiple records at once
        self.env['hr.work.entry.type'].create([
            {
                'code': 'test456',
                'name': "Test we type",
                'country_id': False,
            },
            {
                'code': 'test456',
                'name': "Test we type",
                'country_id': country_us.id,
            },
            {
                'code': 'test456',
                'name': "Test we type",
                'country_id': country_be.id,
            },
        ])

    def test_copy_work_entry_type_generates_unique_code(self):
        """
        Test that copying a work entry type generates a unique code automatically
        """
        country_us = self.env.ref('base.us')
        original = self.env['hr.work.entry.type'].create({
            'code': "MYTEST",
            'name': "My Test",
            'country_id': country_us.id,
        })

        # First copy should get MYTEST_1
        copy1 = original.copy()
        self.assertEqual(copy1.code, 'MYTEST_1')
        self.assertEqual(copy1.country_id, country_us)
        copy2 = original.copy()
        self.assertEqual(copy2.code, 'MYTEST_2')
        copy3 = original.copy()
        self.assertEqual(copy3.code, 'MYTEST_3')

    def test_copy_work_entry_type_different_countries(self):
        """
        Test that copying work entry types with different countries allows same base code
        """
        country_us = self.env.ref('base.us')
        country_be = self.env.ref('base.be')

        original_us, original_be = self.env['hr.work.entry.type'].create([
            {
                'code': "MYTEST",
                'name': "My Test US",
                'country_id': country_us.id,
            },
            {
                'code': "MYTEST",
                'name': "My Test BE",
                'country_id': country_be.id,
            }
        ])
        # Copy US version should get MYTEST_1 for US
        copy_us = original_us.copy()
        self.assertEqual(copy_us.code, 'MYTEST_1')
        self.assertEqual(copy_us.country_id, country_us)
        # Copy BE version should get MYTEST_1 for BE (independent from US)
        copy_be = original_be.copy()
        self.assertEqual(copy_be.code, 'MYTEST_1')
        self.assertEqual(copy_be.country_id, country_be)
