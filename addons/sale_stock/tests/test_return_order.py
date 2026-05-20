# Part of Odoo. See LICENSE file for full copyright and licensing details.

import json
from urllib.parse import urlencode

from odoo.tests import HttpCase, tagged

from odoo.addons.sale_stock.tests.common import TestSaleStockCommon


@tagged("-at_install", "post_install")
class TestReturnOrderController(TestSaleStockCommon, HttpCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.env.company.allow_spontaneous_returns = True
        cls.portal_user = cls._create_new_portal_user()
        cls.warehouse = cls.env["stock.warehouse"].search(
            [("company_id", "=", cls.env.company.id)], limit=1
        )

    def setUp(self):
        super().setUp()
        self.sale_order = self._so_deliver(
            self.product_a, quantity=2, partner=self.portal_user.partner_id
        )
        self.sale_order._portal_ensure_token()

    def test_portal_return_order_tour(self):
        self.start_tour(
            f"/my/orders/{self.sale_order.id}?access_token={self.sale_order.access_token}",
            "sale_stock.portal_return_order_tour",
            login=self.portal_user.login,
        )

    def test_return_order_content(self):
        self.authenticate(self.portal_user.login, self.portal_user.login)
        response = self.url_open(
            "/return/order/content",
            json={
                "params": {
                    "order_id": self.sale_order.id,
                    "access_token": self.sale_order.access_token,
                }
            },
        )
        payload = response.json()
        result = payload["result"]
        self.assertTrue(result["returnable_lines"])
        self.assertEqual(
            result["download_label_url"],
            f"/my/orders/{self.sale_order.id}/download_return_label?access_token={self.sale_order.access_token}",
        )
        self.assertTrue(result["return_reasons"])

    def test_download_return_label(self):
        self.authenticate(self.portal_user.login, self.portal_user.login)
        picking = self.sale_order.picking_ids[:1]
        line = self.sale_order.order_line[:1]
        return_reason = self.env["return.reason"].search([], limit=1)
        picking_details = json.dumps({str(picking.id): [[line.product_id.id, 1.0]]})

        params = urlencode({
            "access_token": self.sale_order.access_token,
            "picking_details": picking_details,
            "return_reason": return_reason.id,
        })
        response = self.url_open(
            f"/my/orders/{self.sale_order.id}/download_return_label?{params}", allow_redirects=False
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("Content-Type"), "application/pdf")
        content_disposition = response.headers.get("Content-Disposition")
        self.assertTrue(f"{self.sale_order.name}.pdf" in content_disposition)
        self.assertTrue(
            self.sale_order.message_ids.filtered(
                lambda m: "return label has been downloaded" in (m.body or "").lower()
            )
        )
