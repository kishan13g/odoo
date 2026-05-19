from collections import defaultdict
import logging

from odoo import _, api, fields, models
from odoo.addons.l10n_fr_pdp_reports.utils import drom_com_territories
from odoo.addons.l10n_fr_pdp_reports.models.pdp_flow import FLOW_OPEN_STATES, FLOW_SENT_STATES, FLOW_OPEN_STATES_SELECTION, FLOW_SENT_STATES_SELECTION
from odoo.exceptions import UserError, ValidationError
from odoo.tools import frozendict

_logger = logging.getLogger(__name__)


class AccountMove(models.Model):
    _inherit = 'account.move'

    l10n_fr_pdp_sent_in_flow_ids = fields.Many2many(
        comodel_name='l10n.fr.pdp.reports.flow',
        string="Sent in PDP Flows",
    )
    l10n_fr_pdp_last_flow_id = fields.Many2one(
        comodel_name='l10n.fr.pdp.reports.flow',
        string="Last PDP Flows",
        compute='_compute_l10n_fr_pdp_last_flow_id',
        # search='_search_l10n_fr_pdp_last_flow_id',
        store=True,  # TODO remove for search
    )
    l10n_fr_pdp_status = fields.Selection(
        selection=[
            ('out_of_scope', "Out of scope"),
            ('error', "Error"),
        ] + FLOW_OPEN_STATES_SELECTION + FLOW_SENT_STATES_SELECTION,
        string="E-Reporting Status",
        compute='_compute_l10n_fr_pdp_status',
        store=True,  # TODO must be stored ?
    )
    l10n_fr_pdp_display_info = fields.Boolean(related='company_id.l10n_fr_f10_enable_reporting')
    l10n_fr_pdp_is_flow_10_report_type = fields.Selection(
        selection=[('transaction', 'Transaction'), ('payment', 'Payment')],
        compute='_compute_l10n_fr_pdp_is_flow_10_type',
        store=True,
    )
    l10n_fr_pdp_is_flow_10_operation_type = fields.Selection(
        selection=[('sale', 'Sale'), ('purchase', 'Purchase')],
        compute='_compute_l10n_fr_pdp_is_flow_10_type',
        store=True,
    )
    l10n_fr_pdp_error_message = fields.Text(
        string="Flow 10 blocking errors",
        compute='_compute_l10n_fr_pdp_error_message',
    )
    l10n_fr_pdp_has_error = fields.Boolean(
        compute='_compute_l10n_fr_pdp_has_error',
        store=True,
        readonly=True,
    )

    # -------------------------------------------------------------------------
    # Compute Methods
    # -------------------------------------------------------------------------

    @api.depends(
        'date',
        'move_type',
        'company_id.account_fiscal_country_id',
        'commercial_partner_id.country_id',
        'commercial_partner_id.vat',
        'l10n_fr_pdp_has_error',
        'line_ids.matched_debit_ids.debit_move_id',
        'line_ids.matched_credit_ids.credit_move_id',
    )
    def _compute_l10n_fr_pdp_last_flow_id(self):
        scopes_moves_map = defaultdict(list)
        Flow = self.env['l10n.fr.pdp.reports.flow']
        for move in self:
            if move.l10n_fr_pdp_is_flow_10_report_type:
                scopes_moves_map[frozendict(Flow._get_scope_params_for_move(move))].append(move.id)
            else:
                move.l10n_fr_pdp_last_flow_id = None
        for scope, move_ids in dict(scopes_moves_map).items():
            moves = self.browse(move_ids)
            domain = [(key, '=', value) for key, value in scope.items()]
            last_flow = Flow.search(
                domain=domain,
                order='id desc',
                limit=1,
            )
            if not last_flow:
                last_flow = Flow._get_open_flow_and_create_if_needed(moves[0])
            moves.l10n_fr_pdp_last_flow_id = last_flow

    # def _search_l10n_fr_pdp_last_flow_id(self, operator, value):
    #     if operator not in ['=', 'in', '!=', 'not in']:
    #         raise UserError(_('Operation not supported'))

    @api.depends(
        'date',
        'move_type',
        'state',
        'company_id.account_fiscal_country_id',
        'commercial_partner_id.country_id',
        'commercial_partner_id.vat',
        'l10n_fr_pdp_has_error',
        'line_ids.matched_debit_ids.debit_move_id',
        'line_ids.matched_credit_ids.credit_move_id',
        'l10n_fr_pdp_last_flow_id',
    )
    def _compute_l10n_fr_pdp_status(self):
        for move in self:
            if move.state == 'draft':
                move.l10n_fr_pdp_status = None
            elif not move.l10n_fr_pdp_is_flow_10_report_type:
                move.l10n_fr_pdp_status = 'out_of_scope'
            elif move.l10n_fr_pdp_has_error:
                move.l10n_fr_pdp_status = 'error'
            else:
                move.l10n_fr_pdp_status = move.l10n_fr_pdp_last_flow_id.state

    @api.depends(
        'state',
        'is_move_sent',
        'move_type',
        'company_id.account_fiscal_country_id',
        'commercial_partner_id.country_id',
        'commercial_partner_id.vat',
        'line_ids.matched_debit_ids.debit_move_id',
        'line_ids.matched_credit_ids.credit_move_id',
    )
    def _compute_l10n_fr_pdp_has_error(self):
        for move in self:
            move.l10n_fr_pdp_has_error = bool(move._get_l10n_fr_pdp_errors(lazy=True))

    @api.depends(
        'move_type',
        'state',
        'company_id.account_fiscal_country_id',
        'commercial_partner_id.country_id',
        'commercial_partner_id.vat',
        'line_ids.matched_debit_ids.debit_move_id',
        'line_ids.matched_credit_ids.credit_move_id',
    )
    def _compute_l10n_fr_pdp_is_flow_10_type(self):
        for move in self:
            if move.state == 'draft' or not move.company_id.l10n_fr_f10_enable_reporting:
                move.l10n_fr_pdp_is_flow_10_report_type = None
                move.l10n_fr_pdp_is_flow_10_operation_type = None
                continue
            is_purchase = move._l10n_fr_pdp_is_purchase()
            is_sale = not is_purchase and move._l10n_fr_pdp_is_sale()
            if is_purchase or is_sale:
                move.l10n_fr_pdp_is_flow_10_report_type = 'transaction'
                move.l10n_fr_pdp_is_flow_10_operation_type = 'purchase' if is_purchase else 'sale'
            elif move.move_type == 'entry':
                if matched := move._l10n_fr_pdp_get_matched_transactions():
                    move.l10n_fr_pdp_is_flow_10_report_type = 'payment'
                    move.l10n_fr_pdp_is_flow_10_operation_type = matched[0].l10n_fr_pdp_is_flow_10_operation_type
                elif move.l10n_fr_pdp_sent_in_flow_ids:
                    # payment was sent but is not linked to an invoice anymore, must create rectificative flow
                    self.env['l10n.fr.pdp.reports.flow']._get_open_flow_and_create_if_needed(move)
            else:
                move.l10n_fr_pdp_is_flow_10_report_type = None
                move.l10n_fr_pdp_is_flow_10_operation_type = None

    @api.depends(
        'date',
        'move_type',
        'company_id.account_fiscal_country_id',
        'commercial_partner_id.country_id',
        'commercial_partner_id.vat',
        'line_ids.matched_debit_ids.debit_move_id',
        'line_ids.matched_credit_ids.credit_move_id',
        'l10n_fr_pdp_is_flow_10_report_type',
    )
    def _compute_l10n_fr_pdp_error_message(self):
        for move in self:
            errors = move._get_l10n_fr_pdp_errors()
            move.l10n_fr_pdp_error_message = '- ' + '\n- '.join(errors) if errors else None


    def _l10n_fr_pdp_get_matched_transactions(self):
        self.ensure_one()
        if self.move_type != 'entry':
            return
        
        return self._get_reconciled_amls().move_id.filtered(
            lambda move: move.l10n_fr_pdp_is_flow_10_report_type == 'transaction' and (
                move._is_downpayment()
                or any(tax.tax_exigibility == 'on_payment' for tax in move.invoice_line_ids.tax_ids)
            )
        )
    # -------------------------------------------------------------------------
    # Business Methods
    # -------------------------------------------------------------------------

    def _l10n_fr_pdp_is_sale(self):
        self.ensure_one()
        return self.is_sale_document(include_receipts=True)

    def _l10n_fr_pdp_is_purchase(self):
        self.ensure_one()
        return self.is_purchase_document(include_receipts=False)

    def _get_l10n_fr_pdp_errors(self, lazy=False):
        """Return the list of validation errors for this move in the context of PDP reporting."""
        self.ensure_one()
        if self.state != 'posted' or self.l10n_fr_pdp_is_flow_10_report_type != 'transaction':
            return []
        transaction_type = self._l10n_fr_pdp_get_transaction_type()
        def check():
            if self.is_sale_document(include_receipts=True) and not self.is_move_sent:
                yield self.env._("Invoice/credit note has not been sent to the customer.")
            if transaction_type == 'b2bi':
                try:
                    self.commercial_partner_id.check_vat()
                except ValidationError:
                    yield self.env._("Invalid partner VAT (%(vat)s).", vat=self.commercial_partner_id.vat)

                # TODO add check move names and adresses of move & linked moves and add baje checks

        if lazy:
            error = next(check(), False)
            return [error] if error else []
        return list(check())

    def _l10n_fr_pdp_get_transaction_type(self):
        """Classify invoice for PDP reporting: b2c, b2bi, or False (domestic B2B)."""
        self.ensure_one()

        if matched_moves := self._l10n_fr_pdp_get_matched_transactions():
            # if payment, get matched move transaction type
            move = matched_moves[0]
        else:
            move = self

        if not move:
            return
        company_country = move.company_id.account_fiscal_country_id.code
        partner_country = move.commercial_partner_id.country_id.code
        partner_vat = move.commercial_partner_id.vat
        operation_type = move.l10n_fr_pdp_is_flow_10_operation_type

        if not operation_type:
            return

        # partner has no vat -> b2c, if is sale, else no VAT has to be reported
        if operation_type == 'sale' and not partner_vat or len(partner_vat) == 1:
            return 'b2c'

        if not partner_country:
            partner_country = self.env['res.country'].search(
                [('code', '=', move.commercial_partner_id._deduce_country_code())]
            )
            if not partner_country:
                return

        company_territory_type = drom_com_territories.get_territory_type(company_country)
        partner_territory_type = drom_com_territories.get_territory_type(partner_country)
        # One party outside French territories => International
        if not partner_territory_type or not company_territory_type:
            return 'b2bi'
        
        # all companies are in e-invoicing zones 
        if {company_territory_type, partner_territory_type}.issubset(drom_com_territories.E_INVOICING_ZONES):
            return  # b2b
        
        # All other cases: International
        return 'b2bi'

    def _is_b2bi_partner_for_purchase(self):
        """Return True when a vendor bill partner is treated as b2bi for Flux 10."""
        self.ensure_one()
        company_country_code = self.company_id.account_fiscal_country_id.code
        partner_country_code = self.commercial_partner_id.country_id.code

        if company_country_code and partner_country_code:
            if drom_com_territories.should_use_einvoicing(company_country_code, partner_country_code):
                return False
            company_is_fr = drom_com_territories.is_france_territory(company_country_code)
            partner_is_fr = drom_com_territories.is_france_territory(partner_country_code)
            return not (company_is_fr and partner_is_fr and company_country_code == partner_country_code)

        vat = (self.commercial_partner_id.vat or '').strip()
        if company_country_code and len(vat) >= 2:
            return vat[:2].upper() != (company_country_code or '')
        return False

    # -------------------------------------------------------------------------
    # CRUD Override
    # -------------------------------------------------------------------------

    def _check_draftable(self):
        """Prevent resetting to draft when invoice already sent to PDP."""
        for move in self:
            if move.l10n_fr_pdp_sent_in_flow_ids:
                raise UserError(self.env._("You cannot reset to draft an invoice already sent to PDP. Create a credit note and issue a new invoice instead or cancel this invoice."))
        return super()._check_draftable()

    def button_cancel(self):
        pass
