from odoo import _, models

from odoo.addons.account_edi_ubl_cii.models.account_edi_common import documents, EUROPEAN_ECONOMIC_AREA_COUNTRY_CODES
from odoo.addons.account.tools import dict_to_xml


class AccountEdiUBLPintEU(models.AbstractModel):
    _inherit = "account.edi.ubl_pint_eu"

    @documents('invoice', 'credit_note')
    def _ubl_add_customization_id_node__sale_invoices(self, vals):
        super()._ubl_add_customization_id_node(vals)
        vals['document_node']['cbc:CustomizationID']['_text'] = 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0'

    @documents('self_invoice', 'self_credit_note')
    def _ubl_add_customization_id_node__self_invoices(self, vals):
        super()._ubl_add_customization_id_node(vals)
        vals['document_node']['cbc:CustomizationID']['_text'] = 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:selfbilling:3.0'

    @documents('invoice', 'credit_note')
    def _ubl_add_profile_id_node__sale_invoices(self, vals):
        super()._ubl_add_profile_id_node(vals)
        vals['document_node']['cbc:ProfileID']['_text'] = 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0'

    @documents('self_invoice', 'self_credit_note')
    def _ubl_add_profile_id_node__self_sale_invoices(self, vals):
        super()._ubl_add_profile_id_node(vals)
        vals['document_node']['cbc:ProfileID']['_text'] = 'urn:fdc:peppol.eu:2017:poacc:selfbilling:01:1.0'

    @documents('invoice', 'self_invoice', 'credit_note', 'self_credit_note')
    def _ubl_get_delivery_node_from_delivery_address__all_invoices(self, vals):
        # Intracom delivery inside European area.
        node = super()._ubl_get_delivery_node_from_delivery_address(vals)
        invoice = vals['invoice']
        customer = vals['customer']
        supplier = vals['supplier']
        if (
            customer.country_id.code in EUROPEAN_ECONOMIC_AREA_COUNTRY_CODES
            and supplier.country_id.code in EUROPEAN_ECONOMIC_AREA_COUNTRY_CODES
            and supplier.country_id != customer.country_id
        ):
            node['cbc:ActualDeliveryDate']['_text'] = invoice.invoice_date
        return node

    @documents('invoice', 'self_invoice', 'credit_note', 'self_credit_note')
    def _ubl_add_payment_means_nodes__all_invoices(self, vals):
        super()._ubl_add_payment_means_nodes(vals)

        # [DK] In Denmark payment code 30 is not allowed. Hardcode to 1 ("unknown")
        # as we cannot deduce this information from the invoice.
        customer = vals['customer'].commercial_partner_id
        if customer.country_code == 'DK':
            nodes = vals['document_node']['cac:PaymentMeans']
            for node in nodes:
                node['cbc:PaymentMeansCode']['_text'] = 1
                node['cbc:PaymentMeansCode']['name'] = 'unknown'

    @documents('credit_note', 'self_credit_note')
    def _ubl_add_billing_reference_nodes__credit_notes(self, vals):
        super()._ubl_add_billing_reference_nodes(vals)

        # [NL-R-001] For suppliers in the Netherlands, if the document is a creditnote, the document MUST
        # contain an invoice reference (cac:BillingReference/cac:InvoiceDocumentReference/cbc:ID)
        credit_note = vals['invoice']
        nodes = vals['document_node']['cac:BillingReference']
        if (
            vals['supplier'].country_code == 'NL'
            and vals['document_type'] == 'credit_note'
            and credit_note.ref
            and not nodes
        ):
            nodes.append({
                'cac:InvoiceDocumentReference': {
                    'cbc:ID': {'_text': credit_note.ref},
                }
            })

    @documents('invoice', 'credit_note', 'self_invoice', 'self_credit_note')
    def _export_document_node_constraints__all_invoices(self, vals):
        constraints = super()._export_document_node_constraints(vals)

        # PEPPOL-EN16931-R003: A buyer reference or purchase order reference MUST be provided.
        if (
            not vals['document_node']['cbc:BuyerReference']
            and not vals['document_node']['cac:OrderReference']
        ):
            constraints['cen_en16931_buyer_reference_and_order_reference_must_not_be_both_present'] = _("A buyer reference or purchase order reference must be provided.")

        return constraints

    @documents('invoice', 'credit_note')
    def _export_document_node_constraints__sale_invoices(self, vals):
        constraints = super()._export_document_node_constraints(vals)
        document_node = vals['document_node']
        invoice = vals['invoice']

        if document_node['cac:AccountingSupplierParty']['cac:Party']['cac:PostalAddress']['cac:Country']['cbc:IdentificationCode'] == 'NL':

            # [NL-R-002] For suppliers in the Netherlands the supplier's address (cac:AccountingSupplierParty/cac:Party
            # /cac:PostalAddress) MUST contain street name (cbc:StreetName), city (cbc:CityName) and post code (cbc:PostalZone)
            constraints.update({
                'nl_r_002_street': self._check_required_fields(vals['supplier'], 'street'),
                'nl_r_002_zip': self._check_required_fields(vals['supplier'], 'zip'),
                'nl_r_002_city': self._check_required_fields(vals['supplier'], 'city'),
            })

            # [NL-R-003] For suppliers in the Netherlands, the legal entity identifier MUST be either a
            # KVK or OIN number (schemeID 0106 or 0190)
            if all(node['CompanyID'] not in ('0106', '0190') for node in document_node['cac:AccountingSupplierParty']['cac:Party']['cac:PartyLegalEntity']):
                constraints['nl_r_003'] = self._check_required_fields(vals['supplier'], 'vat')

            # [NL-R-007] For suppliers in the Netherlands, the supplier MUST provide a means of payment
            # (cac:PaymentMeans) if the payment is from customer to supplier
            if not document_node['cac:PaymentMeans']:
                constraints['nl_r_007'] = self._check_required_fields(invoice, 'partner_bank_id')

            if document_node['cac:AccountingCustomerParty']['cac:Party']['cac:PostalAddress']['cac:Country']['cbc:IdentificationCode'] == 'NL':
                # [NL-R-004] For suppliers in the Netherlands, if the customer is in the Netherlands, the customer
                # address (cac:AccountingCustomerParty/cac:Party/cac:PostalAddress) MUST contain the street name
                # (cbc:StreetName), the city (cbc:CityName) and post code (cbc:PostalZone)
                constraints.update({
                    'nl_r_004_street': self._check_required_fields(vals['customer'], 'street'),
                    'nl_r_004_city': self._check_required_fields(vals['customer'], 'city'),
                    'nl_r_004_zip': self._check_required_fields(vals['customer'], 'zip'),
                })

                # [NL-R-005] For suppliers in the Netherlands, if the customer is in the Netherlands,
                # the customer's legal entity identifier MUST be either a KVK or OIN number (schemeID 0106 or 0190)
                if all(node['CompanyID'] not in ('0106', '0190') for node in document_node['cac:AccountingCustomerParty']['cac:Party']['cac:PartyLegalEntity']):
                    constraints['nl_r_005'] = self._check_required_fields(vals['customer'], 'vat')

        return constraints

    @documents('credit_note')
    def _export_document_node_constraints__credit_note(self, vals):
        constraints = super()._export_document_node_constraints(vals)
        document_node = vals['document_node']
        nsmap = document_node['_nsmap']
        invoice = vals['invoice']

        # [NL-R-001] For suppliers in the Netherlands, if the document is a creditnote, the document MUST contain
        # an invoice reference.
        if (
            document_node['cac:AccountingSupplierParty']['cac:Party']['cac:PostalAddress']['cac:Country']['cbc:IdentificationCode'] == 'NL'
            and dict_to_xml(document_node['cac:BillingReference']['cac:InvoiceDocumentReference']['cbc:ID'], nsmap=nsmap, tag='cbc:ID') is None
        ):
            constraints['nl_r_001'] = self._check_required_fields(invoice, 'ref')

        return constraints
