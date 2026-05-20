# Part of Odoo. See LICENSE file for full copyright and licensing details.

from unittest.mock import patch

from odoo.exceptions import LockError
from odoo.tests import tagged

from odoo.addons.payment.tests.common import PaymentCommon


@tagged("-at_install", "post_install")
class TestIrCron(PaymentCommon):
    def test_run_payment_processing_triggers_cron_if_not_already_running(self):
        IrCron = self.registry["ir.cron"]
        with patch.object(IrCron, "method_direct_trigger") as direct_trigger_mock:
            self.env["ir.cron"]._run_payment_processing()
        self.assertEqual(direct_trigger_mock.call_count, 1)

    def test_run_payment_processing_does_not_trigger_cron_if_already_running(self):
        IrCron = self.registry["ir.cron"]
        with (
            patch.object(IrCron, "lock_for_update", side_effect=LockError("dummy")),
            patch.object(IrCron, "method_direct_trigger") as direct_trigger_mock,
        ):
            self.env["ir.cron"]._run_payment_processing()
        self.assertEqual(direct_trigger_mock.call_count, 0)
