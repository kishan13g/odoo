from collections import Counter

from lxml import etree

from odoo import fields
from odoo.addons.l10n_fr_pdp.tests.common import TestL10nFrPdpCommon
from odoo.tests import tagged
from odoo.tools import file_open


@tagged('post_install', '-at_install', 'test_flow_lifecycle')
class TestPdpReportsFlowLifecycle(TestL10nFrPdpCommon):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()

        cls.company = cls.company_data['company']
        cls.company.write({
            'email': 'info@company.frexample.com',
            'l10n_fr_pdp_periodicity': 'normal_monthly',
            'l10n_fr_pdp_send_to_ppf': True,
            'name': 'NOM MATELAS',
            'siret': '34057796400024',
            'vat': 'FR23334175221',
        })
        cls.env.flush_all()

        cls.b2c_customer = cls.env['res.partner'].create({
            'name': 'PDP B2C Customer',
            'street': '1 rue du Client',
            'zip': '75001',
            'city': 'Paris',
            'country_id': cls.env.ref('base.fr').id,
        })
        cls.b2bi_customer = cls.env['res.partner'].create({
            'name': 'PDP B2BI Customer',
            'street': 'Rue du Paradis, 10',
            'zip': '6870',
            'city': 'Eghezee',
            'country_id': cls.env.ref('base.be').id,
            'vat': 'BE0477472701',
        })

    def _get_tax_on_payment(self):
        return self.env['account.chart.template'].ref('tva_sale_service_0')

    def _create_b2bi_invoice(self, amount, invoice_date, name=None):
        invoice = self._create_invoice_one_line(
            move_type='out_invoice',
            partner_id=self.b2bi_customer,
            product_id=self.product_a,
            price_unit=amount,
            quantity=1.0,
            tax_ids=self._get_tax_on_payment(),
            invoice_date=fields.Date.to_date(invoice_date),
            date=fields.Date.to_date(invoice_date),
            move_name=name,
            post=True,
        )
        invoice.is_move_sent = True
        self.env.flush_all()
        invoice.invalidate_recordset([
            'l10n_fr_pdp_has_error',
            'l10n_fr_pdp_is_flow_10_report_type',
            'l10n_fr_pdp_last_flow_id',
            'l10n_fr_pdp_status',
        ])
        return invoice

    def _register_payment(self, invoices, payment_date, group_payment=True):
        payment = self.env['account.payment.register'].with_context(
            active_model='account.move',
            active_ids=invoices.ids,
        ).create({
            'group_payment': group_payment,
            'journal_id': self.company_data['default_journal_bank'].id,
            'payment_date': fields.Date.to_date(payment_date),
        })._create_payments()
        self.env.flush_all()
        payment.move_id.invalidate_recordset([
            'l10n_fr_pdp_is_flow_10_report_type',
            'l10n_fr_pdp_last_flow_id',
            'l10n_fr_pdp_status',
        ])
        return payment

    def _build_flow_xml(self, flow, moves=None):
        flow._build_payload(moves)
        self.assertTrue(flow.payload_id)
        return etree.fromstring(flow.payload_id.raw)

    def _load_expected_report_xml(self, filename):
        with file_open(f'l10n_fr_pdp_reports/tests/data/{filename}', 'rb', filter_ext=('.xml',)) as report_file:
            return etree.fromstring(report_file.read())

    def _ignore_runtime_report_values(self, xml):
        for xpath in (
            './ReportDocument/Id',
            './ReportDocument/IssueDateTime/DateTimeString',
        ):
            node = xml.find(xpath)
            if node is not None:
                node.text = '___ignore___'
        return xml

    def _assert_flow_matches_report_fixture(self, flow, filename, moves=None):
        actual_xml = self._build_flow_xml(flow, moves)
        expected_xml = self._ignore_runtime_report_values(self._load_expected_report_xml(filename))
        self.assertXmlTreeEqual(actual_xml, expected_xml)

    def test_b2c_invoice_creates_transaction_flow_payload(self):
        invoice = self._create_invoice_one_line(
            move_type='out_invoice',
            partner_id=self.b2c_customer,
            product_id=self.product_a,
            price_unit=100.0,
            quantity=1.0,
            invoice_date=fields.Date.to_date('2025-02-05'),
            post=True,
        )

        self.assertEqual(invoice.l10n_fr_pdp_is_flow_10_report_type, 'transaction')
        flow = invoice.l10n_fr_pdp_last_flow_id
        self.assertTrue(flow)
        self.assertEqual(flow.report_type, 'transaction')
        self.assertEqual(flow.operation_type, 'sale')
        self.env.flush_all()
        flow.invalidate_recordset(['move_ids'])
        self.assertIn(invoice, flow.move_ids)

        flow._build_payload()

        self.assertTrue(flow.payload_id)
        xml = etree.fromstring(flow.payload_id.raw)
        self.assertEqual(xml.tag, 'Report')
        self.assertEqual(xml.findtext('./ReportDocument/TypeCode'), 'IN')

        transactions = xml.findall('./TransactionsReport/ReportPeriod/Transactions')
        self.assertEqual(len(transactions), 1)
        self.assertEqual(transactions[0].findtext('CategoryCode'), 'TLB1')
        self.assertEqual(transactions[0].findtext('TransactionsCurrency'), invoice.currency_id.name)

    def test_b2bi_invoice_creates_transaction_flow(self):
        invoice = self._create_b2bi_invoice(
            amount=100.0,
            invoice_date='2025-02-05',
        )

        self.assertRecordValues(invoice, [{
            'l10n_fr_pdp_is_flow_10_report_type': 'transaction',
            'l10n_fr_pdp_status': 'ready',
        }])
        flow = invoice.l10n_fr_pdp_last_flow_id
        self.assertRecordValues(flow, [{
            'report_type': 'transaction',
            'operation_type': 'sale',
            'state': 'ready',
        }])
        flow.invalidate_recordset(['move_ids'])
        self.assertIn(invoice, flow.move_ids)

    def test_payment_reconciliation_creates_payment_flow(self):
        invoice = self._create_b2bi_invoice(
            amount=100.0,
            invoice_date='2025-09-03',
            name='S2F3_REPORT2025',
        )

        payment = self._register_payment(invoice, '2025-09-03')
        payment_move = payment.move_id

        self.assertEqual(invoice.payment_state, 'paid')
        self.assertRecordValues(payment_move, [{
            'l10n_fr_pdp_is_flow_10_report_type': 'payment',
            'l10n_fr_pdp_status': 'ready',
        }])
        flow = payment_move.l10n_fr_pdp_last_flow_id
        self.assertRecordValues(flow, [{
            'report_type': 'payment',
            'operation_type': 'sale',
            'state': 'ready',
        }])

    def test_payment_flow_matches_reserve_fixture_0292(self):
        invoice_1 = self._create_b2bi_invoice(
            amount=30000.0,
            invoice_date='2025-09-03',
            name='S2F3_REPORT2025',
        )
        invoice_2 = self._create_b2bi_invoice(
            amount=400000.0,
            invoice_date='2025-09-10',
            name='S2F4_REPORT2025',
        )
        payment_1 = self._register_payment(invoice_1, '2025-09-03')
        payment_2 = self._register_payment(invoice_2, '2025-09-09')
        payment_moves = payment_1.move_id | payment_2.move_id
        flows = payment_moves.mapped('l10n_fr_pdp_last_flow_id')

        self.assertEqual(len(flows), 1)
        self._assert_flow_matches_report_fixture(
            flows,
            'FFE1025A_PPF262_PPF2621025000000000000292.xml',
            moves=payment_moves,
        )

    def test_single_payment_reconciled_with_two_invoices_reports_both_invoice_payments(self):
        invoices = self._create_b2bi_invoice(
            amount=30.0,
            invoice_date='2025-09-03',
            name='SINGLE_PAY_A',
        ) | self._create_b2bi_invoice(
            amount=70.0,
            invoice_date='2025-09-03',
            name='SINGLE_PAY_B',
        )

        payment = self._register_payment(invoices, '2025-09-09')
        payment_move = payment.move_id
        flow = payment_move.l10n_fr_pdp_last_flow_id
        xml = self._build_flow_xml(flow, payment_move)
        reported_invoice_ids = [
            invoice_node.findtext('InvoiceId') or invoice_node.findtext('InvoiceID')
            for invoice_node in xml.findall('./PaymentsReport/ReportPeriod/Invoice')
        ]

        self.assertEqual(payment.amount, sum(invoices.mapped('amount_total')))
        self.assertEqual(Counter(reported_invoice_ids), Counter(invoices.mapped('name')))
