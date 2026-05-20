import { registry } from "@web/core/registry";

registry.category("web_tour.tours").add("sale_stock.portal_return_order_tour", {
    steps: () => [
        {
            trigger: ".o_portal_sale_sidebar .o_return_button",
            run: "click",
        },
        {
            trigger: ".modal .o_return_order_dialog",
        },
        {
            trigger: ".modal .o_return_order_dialog button[name='sale_quantity_button_plus']:not([disabled])",
            run: "click",
        },
        {
            trigger: ".modal .o_return_order_dialog select[name='return_reason']",
            run: "selectByIndex 1",
        },
        {
            trigger: ".modal .o_return_order_dialog button[name='continue']:not([disabled])",
            run: "click",
        },
        {
            trigger: ".modal .btn.btn-primary:contains('Download Return Label')",
        },
    ],
});
