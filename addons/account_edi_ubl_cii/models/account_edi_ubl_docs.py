from odoo import models
from odoo.addons.account_edi_ubl_cii.models.account_edi_common import dispatch_by_document, documents, FloatFmt
from odoo.addons.account_edi_ubl_cii.tools import Invoice, CreditNote, DebitNote


class AccountEdiUBL(models.AbstractModel):
    _inherit = "account.edi.ubl"

    @documents('invoice', 'credit_note', 'self_invoice', 'self_credit_note')
    def _ubl_add_line_period_nodes_all_invoices(self, vals):
        super()._ubl_add_line_period_nodes(vals)
        base_line = vals['line_vals']['base_line']
        nodes = vals['line_node']['cac:InvoicePeriod']
        if base_line.get('deferred_start_date') or base_line.get('deferred_end_date'):
            nodes.append({
                'cbc:StartDate': {'_text': base_line['deferred_start_date']},
                'cbc:EndDate': {'_text': base_line['deferred_end_date']},
            })

    @documents('invoice', 'credit_note', 'self_invoice', 'self_credit_note')
    def _ubl_add_id_node__all_invoices(self, vals):
        super()._ubl_add_id_node(vals)
        invoice = vals['invoice']
        vals['document_node']['cbc:ID']['_text'] = invoice.name

    @documents('invoice', 'credit_note', 'self_invoice', 'self_credit_note')
    def _ubl_add_issue_date_node__all_invoices(self, vals):
        super()._ubl_add_issue_date_node(vals)
        invoice = vals['invoice']
        vals['document_node']['cbc:IssueDate']['_text'] = invoice.invoice_date

    @documents('invoice', 'credit_note', 'self_invoice', 'self_credit_note')
    def _ubl_add_due_date_node__all_invoices(self, vals):
        super()._ubl_add_due_date_node(vals)
        invoice = vals['invoice']
        vals['document_node']['cbc:DueDate']['_text'] = invoice.invoice_date_due

    @documents('invoice', 'credit_note', 'self_invoice', 'self_credit_note')
    def _ubl_add_order_reference_node__all_invoices(self, vals):
        super()._ubl_add_order_reference_node(vals)

        invoice = vals['invoice']
        order_ref_node = vals['document_node']['cac:OrderReference']

        # Purchase order reference
        # An identifier of a referenced purchase order, issued by the Buyer.
        # Suppose the following case:
        # - Buyer does a RFQ to the Seller.
        # - Seller confirms with a SO.
        # - Buyer converts the RFQ to a PO.
        # => There is no automatic tracking of this information.
        # Instead, the user can encode this information on 'Customer Reference' a.k.a the 'ref' field.
        # Since ID is required, the fallback is also fine and avoid to force the encoding of this
        # manual information.
        order_ref_node['cbc:ID']['_text'] = invoice.ref or invoice.name

        # Sales order reference
        # An identifier of a referenced sales order issued by the Seller.
        if self.module_installed('sale'):
            so_names = set(invoice.invoice_line_ids.sale_line_ids.order_id.mapped('name'))
            if so_names:
                order_ref_node['cbc:SalesOrderID']['_text'] = ",".join(so_names)

    @documents('invoice', 'credit_note', 'self_invoice', 'self_credit_note')
    def _ubl_get_delivery_node_from_delivery_address___all_invoices(self, vals):
        node = super()._ubl_get_delivery_node_from_delivery_address(vals)
        invoice = vals['invoice']
        if invoice.delivery_date:
            node['cbc:ActualDeliveryDate']['_text'] = invoice.delivery_date
        return node

    @documents('invoice', 'credit_note', 'self_invoice', 'self_credit_note')
    def _ubl_add_payment_terms_nodes__all_invoices(self, vals):
        super()._ubl_add_payment_terms_nodes(vals)
        invoice = vals['invoice']
        if node := self._ubl_get_payment_terms_node_from_payment_term(vals, invoice.invoice_payment_term_id):
            vals['document_node']['cac:PaymentTerms'].append(node)

    @documents('invoice', 'credit_note', 'self_invoice', 'self_credit_note')
    def _ubl_add_legal_monetary_total_prepaid_payable_amount_node__all_invoices(self, vals, in_foreign_currency=True):
        super()._ubl_add_legal_monetary_total_prepaid_payable_amount_node(vals, in_foreign_currency=in_foreign_currency)
        invoice = vals['invoice']
        currency = vals['currency_id'] if in_foreign_currency else vals['company_currency']
        node = vals['legal_monetary_total_node']

        if in_foreign_currency:
            amount_total = invoice.amount_total
            amount_residual = invoice.amount_residual
        else:
            amount_total = invoice.amount_total_signed * -invoice.direction_sign
            amount_residual = invoice.amount_residual_signed * -invoice.direction_sign

        node['cbc:PayableAmount']['_text'] = FloatFmt(
            amount_residual,
            min_dp=currency.decimal_places,
        )
        node['cbc:PrepaidAmount']['_text'] = FloatFmt(
            amount_total - amount_residual,
            min_dp=currency.decimal_places,
        )

    @dispatch_by_document
    def _fill_document_values(self, vals):
        document_node = vals['document_node']
        document_node['_nsmap']['cac'] = "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
        document_node['_nsmap']['cbc'] = "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
        document_node['_nsmap']['ext'] = "urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"

    @documents('invoice', 'self_invoice')
    def _fill_document_values__invoice(self, vals):
        self._fill_document_values(vals)
        document_node = vals['document_node']
        document_node['_template'] = Invoice
        document_node['_nsmap'][None] = "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
        self._ubl_add_version_id_node(vals)
        self._ubl_add_customization_id_node(vals)
        self._ubl_add_profile_id_node(vals)
        self._ubl_add_id_node(vals)
        self._ubl_add_issue_date_node(vals)
        self._ubl_add_due_date_node(vals)
        self._ubl_add_invoice_type_code_node(vals)
        self._ubl_add_notes_nodes(vals)
        self._ubl_add_document_currency_code_node(vals)
        self._ubl_add_tax_currency_code_node(vals)
        self._ubl_add_buyer_reference_node(vals)
        self._ubl_add_order_reference_node(vals)
        self._ubl_add_accounting_supplier_party_node(vals)
        self._ubl_add_accounting_customer_party_node(vals)
        self._ubl_add_invoice_delivery_nodes(vals)
        self._ubl_add_payment_means_nodes(vals)
        self._ubl_add_payment_terms_nodes(vals)
        self._ubl_add_allowance_charge_nodes(vals)
        self._ubl_add_invoice_line_nodes(vals)
        self._ubl_add_tax_totals_nodes(vals)
        self._ubl_add_legal_monetary_total_node(vals)

    @documents('credit_note', 'self_credit_note')
    def _fill_document_values__credit_note(self, vals):
        self._fill_document_values(vals)
        document_node = vals['document_node']
        document_node['_template'] = CreditNote
        document_node['_nsmap'][None] = "urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2"
        self._ubl_add_version_id_node(vals)
        self._ubl_add_customization_id_node(vals)
        self._ubl_add_profile_id_node(vals)
        self._ubl_add_id_node(vals)
        self._ubl_add_issue_date_node(vals)
        self._ubl_add_credit_note_type_code_node(vals)
        self._ubl_add_notes_nodes(vals)
        self._ubl_add_document_currency_code_node(vals)
        self._ubl_add_tax_currency_code_node(vals)
        self._ubl_add_buyer_reference_node(vals)
        self._ubl_add_order_reference_node(vals)
        self._ubl_add_accounting_supplier_party_node(vals)
        self._ubl_add_accounting_customer_party_node(vals)
        self._ubl_add_invoice_delivery_nodes(vals)
        self._ubl_add_payment_means_nodes(vals)
        self._ubl_add_payment_terms_nodes(vals)
        self._ubl_add_allowance_charge_nodes(vals)
        self._ubl_add_credit_note_line_nodes(vals)
        self._ubl_add_tax_totals_nodes(vals)
        self._ubl_add_legal_monetary_total_node(vals)

    @documents('debit_note')
    def _fill_document_values__debit_note(self, vals):
        self._fill_document_values(vals)
        document_node = vals['document_node']
        document_node['_template'] = DebitNote
        document_node['_nsmap'][None] = "urn:oasis:names:specification:ubl:schema:xsd:DebitNote-2"
        self._ubl_add_version_id_node(vals)
        self._ubl_add_customization_id_node(vals)
        self._ubl_add_profile_id_node(vals)
        self._ubl_add_id_node(vals)
        self._ubl_add_issue_date_node(vals)
        self._ubl_add_notes_nodes(vals)
        self._ubl_add_document_currency_code_node(vals)
        self._ubl_add_tax_currency_code_node(vals)
        self._ubl_add_buyer_reference_node(vals)
        self._ubl_add_order_reference_node(vals)
        self._ubl_add_accounting_supplier_party_node(vals)
        self._ubl_add_accounting_customer_party_node(vals)
        self._ubl_add_invoice_delivery_nodes(vals)
        self._ubl_add_payment_means_nodes(vals)
        self._ubl_add_payment_terms_nodes(vals)
        self._ubl_add_allowance_charge_nodes(vals)
        self._ubl_add_debit_note_line_nodes(vals)
        self._ubl_add_tax_totals_nodes(vals)
        self._ubl_add_requested_monetary_total_node(vals)

    @dispatch_by_document
    def _export_document_node_constraints(self, vals):
        return {}

    @dispatch_by_document
    def _export_document(self, vals):
        vals['document_node'] = {
            '_nsmap': {},
            '_template': Invoice,
        }
        self._fill_document_values(vals)

        vals['constraints'] = {
            k: v
            for k, v in self._export_document_node_constraints(vals).items()
            if v
        }
        return vals

    def _init_invoice_export_values(self, invoice):
        vals = {'invoice': invoice.with_context(lang=invoice.partner_id.lang)}
        if invoice.move_type == 'out_invoice':
            document_type = 'invoice'
        elif invoice.move_type == 'out_refund':
            document_type = 'credit_note'
        elif invoice.move_type == 'in_invoice':
            document_type = 'self_invoice'
        elif invoice.move_type == 'in_refund':
            document_type = 'self_credit_note'

        self._ubl_add_values_company(vals, invoice.company_id)
        self._ubl_add_values_currency(vals, invoice.currency_id)
        if document_type in ('invoice', 'credit_note'):
            customer = invoice.partner_id
            supplier = invoice.company_id.partner_id
            delivery = invoice.partner_shipping_id or customer
        elif document_type in ('self_invoice', 'self_credit_note'):
            customer = invoice.company_id.partner_id
            supplier = invoice.partner_id
            delivery = customer.child_ids.filtered(lambda p: p.type == 'delivery')[:1] or customer

        self._ubl_add_values_supplier(vals, supplier)
        self._ubl_add_values_customer(vals, customer)
        self._ubl_add_values_delivery(vals, delivery)

        vals['base_lines'], vals['tax_lines'] = invoice._get_rounded_base_and_tax_lines()

        self._define_document_type(vals, document_type)
        return vals

    def _export_invoice(self, invoice):
        vals = self._init_invoice_export_values(invoice)
        return self._export_document(vals)
