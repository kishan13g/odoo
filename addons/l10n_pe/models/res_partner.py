# Part of Odoo. See LICENSE file for full copyright and licensing details
from odoo import fields, models, api


# Map a PE-specific additional identifier to the SUNAT vat code reported on
# the EDI document (catalogue 06). RUC lives on `vat` (country=PE) and is
# resolved separately.
PE_IDENTIFIER_TO_VAT_CODE = {
    'PE_DNI': '1',
    'FOREIGN_ID': '4',
    'PASSPORT': '7',
    'PE_NDTD': '0',
    'PE_DIC': 'A',
    'PE_IDCR': 'B',
    'PE_TIN': 'C',
    'PE_IN': 'D',
    'PE_TAM': 'E',
    'PE_PTP': 'F',
    'PE_SP': 'G',
    'PE_CPP': 'H',
}


class ResPartner(models.Model):
    _inherit = 'res.partner'

    l10n_pe_district = fields.Many2one(
        'l10n_pe.res.city.district', string='District',
        help='Districts are part of a province or city.')
    l10n_pe_district_name = fields.Char(string='District name', related='l10n_pe_district.name')
    l10n_pe_vat_code = fields.Char(
        string='PE Identification Type Code',
        compute='_compute_l10n_pe_vat_code',
        store=True,
        readonly=True,
        help='SUNAT identification type code (catálogo 06) derived from the partner identifiers.',
    )

    @api.depends('vat', 'country_id', 'additional_identifiers')
    def _compute_l10n_pe_vat_code(self):
        for partner in self:
            partner.l10n_pe_vat_code = partner._l10n_pe_get_vat_code()

    def _l10n_pe_get_vat_code(self):
        """ Return the SUNAT identification type code (catálogo 06) for this partner.

        Resolution order:
            1. PE-specific additional identifier (DNI, FID, NDTD, DIC, …) → its mapped code.
            2. PE partner with `vat` set → '6' (RUC).
            3. Otherwise → '0' (foreign tax document without RUC, the SUNAT default).

        Returns '' on an empty recordset, matching the pre-refactor behaviour of the
        `l10n_latam_identification_type_id.l10n_pe_vat_code` chain (callers run this
        on `move.partner_id` mid-`create`, before the partner is assigned).
        """
        if not self:
            return ''
        identifier_type, _value = self._get_mapped_additional_identifier_data(PE_IDENTIFIER_TO_VAT_CODE)
        if identifier_type:
            return PE_IDENTIFIER_TO_VAT_CODE[identifier_type]
        if self.vat and self.country_code == 'PE':
            return '6'
        return '0'

    def _l10n_pe_get_identifier_types(self):
        """ PE-applicable additional identifier keys, resolved dynamically from the
        centralized catalog so new identifiers added there are picked up automatically. """
        return self.get_available_additional_identifiers_metadata('PE').keys()

    def _l10n_pe_get_id_number(self):
        """ Return the document number to report for this partner. """
        return self._get_additional_identifier_number(self._l10n_pe_get_identifier_types())

    def _l10n_pe_get_id_label(self):
        """ Return the label of the partner's primary identification (RUC, DNI, …)
        for use on PE invoice/report documents. Empty when nothing is set. """
        return self._get_additional_identifier_label(
            self._l10n_pe_get_identifier_types(),
            domestic_country='PE', domestic_label='RUC', foreign_fallback_key='PE_NDTD',
        )

    @api.onchange('l10n_pe_district')
    def _onchange_l10n_pe_district(self):
        if self.l10n_pe_district:
            self.city_id = self.l10n_pe_district.city_id

    @api.onchange('city_id')
    def _onchange_l10n_pe_city_id(self):
        if self.city_id and self.l10n_pe_district.city_id and self.l10n_pe_district.city_id != self.city_id:
            self.l10n_pe_district = False

    @api.model
    def _formatting_address_fields(self):
        """Returns the list of address fields usable to format addresses."""
        return super()._formatting_address_fields() + ['l10n_pe_district_name']

    def _get_frontend_writable_fields(self):
        frontend_writable_fields = super()._get_frontend_writable_fields()
        frontend_writable_fields.add('l10n_pe_district')

        return frontend_writable_fields
