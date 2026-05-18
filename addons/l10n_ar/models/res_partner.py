# Part of Odoo. See LICENSE file for full copyright and licensing details.
from odoo import fields, models, api, _
from odoo.exceptions import UserError, ValidationError
import stdnum.ar
import re
import logging

_logger = logging.getLogger(__name__)


# Map AR-specific additional identifiers to the AFIP catalog code reported on
# EDI/legal documents. CUIT (80) lives on `vat` (country=AR) and is resolved
# separately.
AR_IDENTIFIER_TO_AFIP_CODE = {
    'AR_CUIL': '86',
    'AR_DNI': '96',
    'PASSPORT': '94',
    'FOREIGN_ID': '91',
    'AR_SIGD': '99',
    'AR_CDI': '87',
    'AR_LE': '89',
    'AR_LC': '90',
    'AR_ET': '92',
    'AR_AN': '93',
    'AR_CIBAR': '95',
    'AR_CDM': '30',
    'AR_UPAPP': '88',
    'AR_CPF': '0',
    'AR_CBA': '1',
    'AR_CCAT': '2',
    'AR_CCOR': '3',
    'AR_CCORR': '4',
    'AR_CIER': '5',
    'AR_CIJ': '6',
    'AR_CIMEN': '7',
    'AR_CILR': '8',
    'AR_CIS': '9',
    'AR_CISJ': '10',
    'AR_CISL': '11',
    'AR_CISF': '12',
    'AR_CISDE': '13',
    'AR_CIT': '14',
    'AR_CCHA': '16',
    'AR_CCHU': '17',
    'AR_CIF': '18',
    'AR_CIMIS': '19',
    'AR_CIN': '20',
    'AR_CILP': '21',
    'AR_CIRN': '22',
    'AR_CISC': '23',
    'AR_CITDF': '24',
}


class ResPartner(models.Model):
    _inherit = 'res.partner'

    l10n_ar_vat = fields.Char(
        compute='_compute_l10n_ar_vat', string="VAT", help='Computed field that returns VAT or nothing if this one'
        ' is not set for the partner')
    l10n_ar_formatted_vat = fields.Char(
        compute='_compute_l10n_ar_formatted_vat', string="Formatted VAT", help='Computed field that will convert the'
        ' given VAT number to the format {person_category:2}-{number:10}-{validation_number:1}')

    l10n_ar_gross_income_number = fields.Char('Gross Income Number')
    l10n_ar_gross_income_type = fields.Selection(
        [('multilateral', 'Multilateral'), ('local', 'Local'), ('exempt', 'Exempt')],
        'Gross Income Type', help='Argentina: Type of gross income: exempt, local, multilateral.')
    l10n_ar_afip_responsibility_type_id = fields.Many2one(
        'l10n_ar.afip.responsibility.type', string='ARCA Responsibility Type', index='btree_not_null', help='Defined by ARCA to'
        ' identify the type of responsibilities that a person or a legal entity could have and that impacts in the'
        ' type of operations and requirements they need.')
    l10n_ar_afip_code = fields.Char(
        string='AFIP Identification Code',
        compute='_compute_l10n_ar_afip_code', store=True,
        help='AFIP catalog code (catálogo A4) derived from the partner identifiers.',
    )

    @api.depends('vat', 'country_id', 'additional_identifiers')
    def _compute_l10n_ar_afip_code(self):
        for partner in self:
            partner.l10n_ar_afip_code = partner._l10n_ar_get_afip_code() or False

    def _l10n_ar_get_afip_code(self):
        """ Return the AFIP identification code for this partner.

        Resolution order:
            1. AR-specific additional identifier (DNI, CUIL, PAS, FID, …) → its mapped code.
            2. AR partner with `vat` set → '80' (CUIT).
            3. Non-AR partner with `vat` set → '91' (Foreign ID).
            4. Otherwise empty string.
        """
        identifier_type, _value = self._get_mapped_additional_identifier_data(AR_IDENTIFIER_TO_AFIP_CODE)
        if identifier_type:
            return AR_IDENTIFIER_TO_AFIP_CODE[identifier_type]
        if self.vat:
            return '80' if self.country_code == 'AR' else '91'
        return ''

    def _l10n_ar_get_identifier_types(self):
        """ AR-applicable additional identifier keys, resolved dynamically from the
        centralized catalog so new identifiers added there are picked up automatically. """
        return self.get_available_additional_identifiers_metadata('AR').keys()

    def _l10n_ar_get_id_number(self):
        """ Return the document number to report for this partner. """
        return self._get_additional_identifier_number(self._l10n_ar_get_identifier_types())

    def _l10n_ar_get_id_label(self):
        """ Return the label of the partner's primary identification (CUIT, DNI, …). """
        return self._get_additional_identifier_label(
            self._l10n_ar_get_identifier_types(),
            domestic_country='AR', domestic_label='CUIT', foreign_fallback_key='FOREIGN_ID',
        )

    @api.depends('l10n_ar_vat')
    def _compute_l10n_ar_formatted_vat(self):
        """ This will add some dash to the CUIT number (VAT AR) in order to show in his natural format:
        {person_category}-{number}-{validation_number} """
        recs_ar_vat = self.filtered('l10n_ar_vat')
        for rec in recs_ar_vat:
            try:
                rec.l10n_ar_formatted_vat = stdnum.ar.cuit.format(rec.l10n_ar_vat)
            except Exception as error:
                rec.l10n_ar_formatted_vat = rec.l10n_ar_vat
                _logger.runbot("Argentinean VAT was not formatted: %s", repr(error))
        remaining = self - recs_ar_vat
        remaining.l10n_ar_formatted_vat = False

    @api.depends('vat', 'country_id', 'additional_identifiers')
    def _compute_l10n_ar_vat(self):
        """ Returns the partner's CUIT (compact form) or False when the partner is not a CUIT-bearing
        Argentinean entity. """
        recs_ar_vat = self.filtered(lambda x: x._l10n_ar_get_afip_code() == '80' and x.vat)
        for rec in recs_ar_vat:
            rec.l10n_ar_vat = stdnum.ar.cuit.compact(rec.vat)
        remaining = self - recs_ar_vat
        remaining.l10n_ar_vat = False

    @api.depends('vat', 'country_id', 'additional_identifiers', 'l10n_ar_vat')
    def _compute_is_company(self):
        "True if partner is considered a company in Argentina, based on Identification Type and CUIT prefix."
        l10n_ar_partners = self.filtered(
            lambda p: not p._is_vat_void(p.vat)
                and p._l10n_ar_get_afip_code()
                and p.country_code == 'AR'
        )
        for partner in l10n_ar_partners:
            afip_code = partner._l10n_ar_get_afip_code()
            prefix = (partner.l10n_ar_vat or '')[:2]

            if afip_code == '80' and prefix in ('30', '33', '34', '51', '55'):  # CUIT
                partner.is_company = True
            else:
                partner.is_company = False  # CUIL or DNI or Unknown type → default to individual

        super(ResPartner, self - l10n_ar_partners)._compute_is_company()

    def _check_vat(self, validation='error'):
        # AR partners whose primary identifier is not CUIT (e.g. DNI, CUIL) must
        # be validated against that identifier's rules, not the generic CUIT-based VAT check.
        l10n_ar_non_vat = self.filtered(
            lambda p: p.vat
            and p.country_code == 'AR'
            and p._l10n_ar_get_afip_code() not in ('', '80')
        )
        super(ResPartner, self - l10n_ar_non_vat)._check_vat(validation=validation)
        for partner in l10n_ar_non_vat:
            if id_number := partner._get_id_number_sanitize():
                partner.vat = str(id_number)
            if validation == 'error':
                partner._l10n_ar_identification_validation()

    @api.model
    def _commercial_fields(self):
        return super()._commercial_fields() + ['l10n_ar_afip_responsibility_type_id']

    def ensure_vat(self):
        """ This method is a helper that returns the VAT number is this one is defined if not raise an UserError.

        VAT is not mandatory field but for some Argentinean operations the VAT is required, for eg  validate an
        electronic invoice, build a report, etc.

        This method can be used to validate is the VAT is proper defined in the partner """
        self.ensure_one()
        if not self.l10n_ar_vat:
            raise UserError(_('No VAT configured for partner [%i] %s', self.id, self.name))
        return self.l10n_ar_vat

    def _get_frontend_writable_fields(self):
        frontend_writable_fields = super()._get_frontend_writable_fields()
        frontend_writable_fields.add('l10n_ar_afip_responsibility_type_id')

        return frontend_writable_fields

    def _get_validation_module(self):
        self.ensure_one()
        afip_code = self._l10n_ar_get_afip_code()
        if afip_code in ['80', '86']:
            return stdnum.ar.cuit
        elif afip_code == '96':
            return stdnum.ar.dni

    def _l10n_ar_identification_validation(self):
        for rec in self.filtered('vat'):
            try:
                module = rec._get_validation_module()
            except Exception as error:
                module = False
                _logger.runbot("Argentinean document was not validated: %s", repr(error))

            if not module:
                continue
            label = rec._l10n_ar_get_id_label() or _("Identification")
            try:
                module.validate(rec.vat)
            except module.InvalidChecksum:
                raise ValidationError(_('The validation digit is not valid for "%s"', label))
            except module.InvalidLength:
                raise ValidationError(_('Invalid length for "%s"', label))
            except module.InvalidFormat:
                raise ValidationError(_('Only numbers allowed for "%s"', label))
            except module.InvalidComponent:
                valid_cuit = ('20', '23', '24', '27', '30', '33', '34', '50', '51', '55')
                raise ValidationError(_('CUIT number must be prefixed with one of the following: %s', ', '.join(valid_cuit)))
            except Exception as error:
                raise ValidationError(repr(error))

    def _get_id_number_sanitize(self):
        """ Sanitize the identification number. Return the digits/integer value of the identification number
        If not vat number defined return 0 """
        self.ensure_one()
        if not self.vat:
            return 0
        if self._l10n_ar_get_afip_code() in ['80', '86']:
            # Compact is the number clean up, remove all separators leave only digits
            res = int(stdnum.ar.cuit.compact(self.vat))
        else:
            id_number = re.sub('[^0-9]', '', self.vat)
            res = id_number and int(id_number)
        return res
