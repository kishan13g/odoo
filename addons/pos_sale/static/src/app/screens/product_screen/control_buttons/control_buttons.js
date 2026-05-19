import { patch } from "@web/core/utils/patch";
import { ControlButtons } from "@point_of_sale/app/screens/product_screen/control_buttons/control_buttons";
import { SelectCreateDialog } from "@web/views/view_dialogs/select_create_dialog";

patch(ControlButtons.prototype, {
    onClickQuotation() {
        const context = {
            search_view_ref: "pos_sale.sale_order_list_inherit_pos_sale",
            list_view_ref: "pos_sale.view_sale_order_list_pos_sale",
        };
        if (this.partner) {
            context["search_default_partner_id"] = this.partner.id;
        }

        let domain = [
            ["state", "!=", "cancel"],
            ["invoice_status", "!=", "invoiced"],
            ["currency_id", "=", this.pos.currency.id],
        ];
        if (this.pos.getOrder()?.getPartner()) {
            domain = [
                ...domain,
                ["partner_id", "any", [["id", "child_of", [this.pos.getOrder().getPartner().id]]]],
            ];
        }

        this.dialog.add(SelectCreateDialog, {
            resModel: "sale.order",
            noCreate: true,
            multiSelect: false,
            domain,
            context: context,
            title: "Quotation / Order",
            onSelected: async (resIds) => {
                await this.pos.onClickSaleOrder(resIds[0]);
            },
        });
    },
});
