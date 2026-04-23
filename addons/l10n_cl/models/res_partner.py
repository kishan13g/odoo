# -*- coding: utf-8 -*-
# Part of Odoo. See LICENSE file for full copyright and licensing details.
from odoo import api, fields, models


class ResPartner(models.Model):
    _inherit = 'res.partner'

    l10n_cl_sii_taxpayer_type = fields.Selection(
        [
            ('1', 'VAT Affected (1st Category)'),
            ('2', 'Fees Receipt Issuer (2nd category)'),
            ('3', 'End Consumer'),
            ('4', 'Foreigner'),
        ],
        string='Taxpayer Type',
        index='btree_not_null',
        help='1 - VAT Affected (1st Category) (Most of the cases)\n'
             '2 - Fees Receipt Issuer (Applies to suppliers who issue fees receipt)\n'
             '3 - End consumer (only receipts)\n'
             '4 - Foreigner')
    l10n_cl_activity_description = fields.Char(string='Activity Description', help="Chile: Economic activity.")

    @api.model
    def _commercial_fields(self):
        return super()._commercial_fields() + ['l10n_cl_sii_taxpayer_type']

    def _l10n_cl_get_identifier_types(self):
        """ CL-applicable additional identifier keys (RUN, FOREIGN_ID, PASSPORT, …),
        resolved dynamically from the centralized catalog so new identifiers added there
        are picked up without touching the report. """
        return self.get_available_additional_identifiers_metadata('CL').keys()

    def _l10n_cl_get_id_number(self):
        """ Return the document number to report for this partner (RUT, RUN, DNI, …). """
        return self._get_additional_identifier_number(self._l10n_cl_get_identifier_types(), fallback_vat=False)

    def _l10n_cl_get_id_label(self):
        """ Return the label of the partner's primary identification (RUT, RUN, DNI, …)
        for use on CL invoice/report documents. Empty when nothing is set. """
        return self._get_additional_identifier_label(
            self._l10n_cl_get_identifier_types(),
            domestic_country='CL', domestic_label='RUT', foreign_fallback_key='FOREIGN_ID',
        )

    def _format_dotted_vat_cl(self, vat):
        vat_l = vat.split('-')
        n_vat, n_dv = vat_l[0], vat_l[1]
        return '%s-%s' % (format(int(n_vat), ',d').replace(',', '.'), n_dv)
