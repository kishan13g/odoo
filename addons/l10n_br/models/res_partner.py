# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import api, fields, models


class ResPartner(models.Model):
    _inherit = 'res.partner'

    l10n_br_ie_code = fields.Char(string="IE", help="State Tax Identification Number. Should contain 9-14 digits.")
    l10n_br_im_code = fields.Char(string="IM", help="Municipal Tax Identification Number")
    l10n_br_isuf_code = fields.Char(string="SUFRAMA code", help="SUFRAMA registration number.")

    def _get_frontend_writable_fields(self):
        frontend_writable_fields = super()._get_frontend_writable_fields()
        frontend_writable_fields.update({'street_number', 'street_name', 'street_number2'})

        return frontend_writable_fields

    @api.depends('vat', 'additional_identifiers', 'country_id', 'commercial_partner_id')
    def _compute_is_company(self):
        """
        Override. The deciding factor of what makes a partner
        is_company has changed with the adoption of additional identifiers
        CNPJ (vat) [business]: True
        CPF (BR_CN additional identifier) [individual]: False
        Neither set: defaults to True (company) for top-level partners,
        since unidentified BR partners are typically establishments rather
        than citizens. Child partners (address contacts, delivery addresses)
        always follow their commercial entity and never compute to True
        on their own.
        """
        l10n_br_partners = self.filtered(lambda p: p.country_code == 'BR')
        for partner in l10n_br_partners:
            partner.is_company = (
                partner.commercial_partner_id == partner
                and partner._l10n_br_get_vat_type() != 'cpf'
            )

        super(ResPartner, self - l10n_br_partners)._compute_is_company()

    def _l10n_br_get_vat_type(self):
        """
        Return
        - 'cnpj' when the partner has a company tax id stored on vat,
        - 'cpf' when the citizen id BR_CN is storeds in additional_identifiers,
        - False otherwise.
        """
        self.ensure_one()
        if self.vat:
            return 'cnpj'
        if self._get_additional_identifier('BR_CN'):
            return 'cpf'
        return False

    def _l10n_br_get_id_number(self):
        """
        Return the identification number
        - CNPJ number stored on vat for companies
        - CPF number stored in BR_CN of additional_identifier for individuals
        """
        return self._get_additional_identifier_number(['BR_CN'], fallback_vat=False)
