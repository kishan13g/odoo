from odoo import fields, models


class TestOrmDomainExpressionCountry(models.Model):
    _name = 'test_orm.domain_expression.country'
    _description = 'Test ORM Domain Expression Country'
    _inherit = ['test_orm.country']

    name = fields.Char(required=True, translate=True)
    state_ids = fields.One2many('test_orm.domain_expression.country.state', 'country_id')


class TestOrmDomainExpressionCountryState(models.Model):
    _name = 'test_orm.domain_expression.country.state'
    _description = 'Test ORM Domain Expression Country State'
    _inherit = ['test_orm.country.state']

    country_id = fields.Many2one('test_orm.domain_expression.country', required=True)
