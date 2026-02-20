from odoo import models


class AccountEdiUBLPintEU(models.AbstractModel):
    _name = "account.edi.ubl_pint_eu"
    _inherit = 'account.edi.ubl_pint'
    _description = "UBL PINT-EU Layer"
